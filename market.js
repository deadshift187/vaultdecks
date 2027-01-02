// Vault Market: buy / sell / trade between collectors, inside the app.
// The database does the policing (supabase/migrations/2026122200*_market*.sql): one profile per person, no repeat or
// duplicate-cert listings, auto-flags (stolen cert, proxy/reseal words, off-app payment, phone/email, price far under market),
// public feed shows only moderation = 'ok'. This file is the data layer (cloud + demo) and the screens.
import { offappReason, assertInApp } from "./offapp.js";

// R212: a priced listing 5%+ under its market value gets a small green "12% under" tag, so deals stand out without math.
export const dealPct = (l) => { const p = Number(l?.price), m = Number(l?.market_value); const d = p > 0 && m > 0 ? Math.round((1 - p / m) * 100) : 0; return d >= 5 ? d : 0; };   // judged on the shown (rounded) number
// R229: Market sort chip cycles Newest → Price ↑ → Price ↓. Trades / unpriced go last either way.
const SORTS = { "": "↕ Newest", asc: "Price ↑", desc: "Price ↓" };
export const sortListings = (rows, dir) => { const p = (l) => (Number(l.price) > 0 ? Number(l.price) : null);
  return [...rows].sort((a, b) => (p(a) == null) - (p(b) == null) || (p(a) == null ? 0 : dir === "desc" ? p(b) - p(a) : p(a) - p(b))); };
const dealTag = (l) => { const d = dealPct(l); return d ? `<div class="mkdeal">${d}% under market</div>` : ""; };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Ratings are stars plus taps, never typed words, so there's nothing to police. Only these can be shown.
export const PRAISE = ["As described", "Fast", "Packed well", "Good to talk to", "Would deal again"];
const praise = (tags) => PRAISE.filter((x) => (tags || []).includes(x)).join(", ");
export const topPraise = (rows) => PRAISE.map((x) => [x, rows.filter((r) => String(r.body || "").split(", ").includes(x)).length]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
const cashOf = (v) => { const n = Number(String(v ?? "").replace(/[$,\s]/g, "")); return n > 0 ? Math.round(n * 100) / 100 : null; };   // "$1,200" is 1200
const money = (n) => n == null || n === "" ? "" : "$" + Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
// Placeholder for a listing with no photo: match what it is instead of always a card.
export const tileIcon = (l) => { const c = String(l?.category || "").toLowerCase(), s = String(l?.title || "").toLowerCase();
  return c === "coins" ? "🪙" : c === "comics" || c === "magazines" ? "📚" : c === "video_games" ? "🎮" : c === "funko" || c === "toys" ? "🧸" : c === "lego" ? "🧱"
    : /booster box|\betb\b|elite trainer|display|\bpack\b|blister|tin\b|bundle|case\b/.test(s) ? "📦" : "🃏"; };
const MODES = { sale: "For sale", trade: "Trade", sale_trade: "Sale or trade", show: "Showing off" };
const REASONS = [["fake", "May not be genuine"], ["stolen", "May be on a stolen list"], ["scam", "Scam"], ["spam", "Spam"], ["duplicate", "Duplicate"], ["offensive", "Offensive"], ["other", "Other"]];

// Price hint under the offer box. The "fair middle" only makes sense when the ask is above market: when it's at or under
// market, a middle would sit above the asking price, so say the ask is already a fair deal instead.
export function offerHint(price, market) {
  const p = Number(price), m = Number(market);
  if (!(p > 0) || !(m > 0)) return "";
  if (m >= p) return `Asking is at or under market (${money(m)}): full price is a fair deal.`;
  return `Fair middle between ask and market: ${money(Math.round((p + m) / 2))}.`;
}

// Inbox: one line per person, newest first. inAt = their last message to you.
export function threadsOf(rows, me, who = {}) {
  const by = new Map();
  for (const m of [...rows].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))) {
    const mine = m.from_user === me, other = mine ? m.to_user : m.from_user; let t = by.get(other);
    if (!t) by.set(other, (t = { other, handle: who[other]?.handle || "member", verified: !!who[other]?.verified_at, body: m.body, mine, at: m.created_at, inAt: null, listing: null }));
    if (!mine && !t.inAt) t.inAt = m.created_at;
    if (!t.listing && m.listing) t.listing = m.listing;
  }
  return [...by.values()];
}
// What you haven't looked at yet: threads with a newer message, offers to you, and answers to offers you sent.
const later = (a, b) => !!a && (!b || Date.parse(a) > Date.parse(b));
const offerAt = (o) => (!o.mine && o.status === "open" ? o.created_at : o.mine && ["accepted", "declined"].includes(o.status) ? o.updated_at || o.created_at : !o.mine && o.status === "withdrawn" ? null : null);
export const freshOffer = (o, seen) => later(offerAt(o), seen?.offers);
export const newsOf = (threads, offers, seen = {}) => threads.filter((t) => later(t.inAt, seen[t.other])).length + offers.filter((o) => freshOffer(o, seen)).length;
const seenKey = (me) => "vd_mk_seen_" + me;
const seenOf = (me) => { try { return JSON.parse(localStorage.getItem(seenKey(me)) || "{}"); } catch { return {}; } };
const sawIt = (me, k, at) => { if (!me || !at) return; const s = seenOf(me); if (later(at, s[k])) { s[k] = at; try { localStorage.setItem(seenKey(me), JSON.stringify(s)); } catch { /* full */ } } };
export async function marketNews(mk) { const [me, t, o] = await Promise.all([mk.me(), mk.inbox(), mk.offers()]); return me ? newsOf(t, o, seenOf(me)) : 0; }

// ---------------------------------------------------------------- cloud (Supabase, row-level security)
export function cloudMarket(db) {
  const must = ({ data, error }) => { if (error) throw new Error(friendly(error.message)); return data; };
  const me = async () => (await db.auth.getUser()).data.user?.id;
  const pub = (p) => (p ? db.storage.from("market").getPublicUrl(p).data.publicUrl : "");
  // A listing closes when an offer is accepted, and then only its seller can read it. Remember what you offered on or wrote about, so it doesn't turn into "Item".
  const seen = new Map(), KEEP = "vd_mk_kept", kept = () => { try { return JSON.parse(localStorage.getItem(KEEP)) || {}; } catch { return {}; } };
  const keep = (id) => { const l = seen.get(id); if (!l) return; const k = kept(); delete k[id]; k[id] = l; try { localStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(Object.entries(k).slice(-100)))); } catch { /* full */ } };
  const recall = (r) => (r.want_id && !r.want && kept()[r.want_id] ? { ...r, want: { id: r.want_id, title: kept()[r.want_id].title } } : r.listing || !r.listing_id || !kept()[r.listing_id] ? r : { ...r, listing: { id: r.listing_id, ...kept()[r.listing_id], closed: true } });
  const withSellers = async (rows) => {
    for (const r of rows) seen.set(r.id, { title: r.title, price: r.price, cert: r.cert, grader: r.grader, photos: r.photos || [] });
    const ids = [...new Set(rows.map((r) => r.user_id))];
    const ps = ids.length ? must(await db.from("market_profiles").select("user_id, handle, display_name, city, rating_avg, rating_count, deals, verified_at, avatar_path, accent").in("user_id", ids)) : [];
    const by = Object.fromEntries(ps.map((p) => [p.user_id, { ...p, avatar: pub(p.avatar_path) }]));
    return rows.map((r) => ({ ...r, seller: by[r.user_id] || null, pics: (r.photos || []).map((x) => /^https?:/.test(x) ? x : pub(x)) }));
  };
  // The block list sits on your own sign-in record: private to you, and it follows you to every device.
  const box = { get: async () => (await db.auth.getUser()).data.user?.user_metadata?.blocked || [], set: async (l) => { must(await db.auth.updateUser({ data: { blocked: l } })); } };
  return withBlocks({
    me,
    async profile(uid) { const id = uid || await me(); const p = must(await db.from("market_profiles").select("*").eq("user_id", id).maybeSingle()); return p && { ...p, avatar: pub(p.avatar_path), banner: pub(p.banner_path) }; },
    async saveProfile(p) {
      const id = await me();
      // One account per device: the database refuses a second profile from a phone already tied to another account.
      let dev = localStorage.getItem("vd_dev"); if (!dev) { dev = crypto.randomUUID() + crypto.randomUUID(); localStorage.setItem("vd_dev", dev); }
      await db.from("market_devices").insert({ user_id: id, device_hash: dev.replace(/-/g, "").slice(0, 64) });
      const row = { display_name: p.display_name || null, city: p.city || null, bio: p.bio || null, accent: p.accent || null };
      // The database lets you set the username once and edit the rest later, so this can't be an upsert (it was refused).
      const old = must(await db.from("market_profiles").select("user_id").eq("user_id", id).maybeSingle());
      return must(old ? await db.from("market_profiles").update(row).eq("user_id", id).select().single()
        : await db.from("market_profiles").insert({ ...row, user_id: id, handle: p.handle }).select().single());
    },
    async uploadPhoto(blob) { const id = await me(); const path = `${id}/${crypto.randomUUID()}.jpg`; must(await db.storage.from("market").upload(path, blob, { contentType: blob.type || "image/jpeg" })); return path; },
    async feed({ q = "", cat = "", mode = "" } = {}) {
      let s = db.from("listings").select("*").eq("status", "active").eq("visibility", "public").eq("moderation", "ok").order("bumped_at", { ascending: false }).limit(60);
      const mq = marketQ(q); for (const w of mq.title) s = s.ilike("title", `%${w}%`);
      if (cat) s = s.eq("category", cat);
      if (mode === "trade") s = s.in("mode", ["trade", "sale_trade"]); else if (mode === "sale") s = s.in("mode", ["sale", "sale_trade"]);
      return withSellers(must(await s).filter((l) => listingHit(l, mq)));
    },
    async mine() { return withSellers(must(await db.from("listings").select("*").eq("user_id", await me()).neq("status", "removed").order("created_at", { ascending: false }))); },
    async byUser(uid) { return withSellers(must(await db.from("listings").select("*").eq("user_id", uid).eq("status", "active").eq("moderation", "ok").order("bumped_at", { ascending: false }).limit(60))); },
    async create(l) { return must(await db.from("listings").insert({ ...l, user_id: await me() }).select().single()); },
    async setStatus(id, status) { must(await db.from("listings").update({ status }).eq("id", id)); },
    async offer(o) { assertInApp(`${o.trade_text || ""} ${o.message || ""}`); if (o.listing_id || o.want_id) keep(o.listing_id || o.want_id); return must(await db.from("offers").insert({ ...o, from_user: await me(), status: "open" }).select().single()); },
    async offers() {
      const id = await me();
      const rows = must(await db.from("offers").select("*, listing:listings(id, title, price, photos, item_id, cert, grader), want:wants(id, title)").or(`from_user.eq.${id},to_user.eq.${id}`).order("created_at", { ascending: false }).limit(100));
      return rows.map((o) => ({ ...recall(o), mine: o.from_user === id }));
    },
    async respond(id, status) { must(await db.from("offers").update({ status, updated_at: new Date().toISOString() }).eq("id", id)); },
    // One rating per person per deal; the server only takes them after an accepted offer.
    async rate(o, stars, tags) { must(await db.from("reviews").insert({ offer_id: o.id, reviewer: await me(), reviewee: o.mine ? o.to_user : o.from_user, stars, body: praise(tags) || null })); },
    async rated() { return must(await db.from("reviews").select("offer_id, stars").eq("reviewer", await me()).order("created_at", { ascending: false }).limit(200)); },
    async ratings(uid) { return must(await db.from("reviews").select("stars, body, created_at").eq("reviewee", uid).order("created_at", { ascending: false }).limit(100)); },
    async messages(other, listingId) {
      const id = await me();
      let s = db.from("market_messages").select("*").or(`and(from_user.eq.${id},to_user.eq.${other}),and(from_user.eq.${other},to_user.eq.${id})`).order("created_at", { ascending: false }).limit(200);
      if (listingId) s = s.eq("listing_id", listingId);
      return must(await s).reverse().map((m) => ({ ...m, mine: m.from_user === id }));
    },
    async inbox() {
      const id = await me(); if (!id) return [];
      const rows = must(await db.from("market_messages").select("from_user, to_user, body, created_at, listing_id, listing:listings(id, title)").or(`from_user.eq.${id},to_user.eq.${id}`).order("created_at", { ascending: false }).limit(300));
      const ids = [...new Set(rows.map((m) => (m.from_user === id ? m.to_user : m.from_user)))];
      const ps = ids.length ? must(await db.from("market_profiles").select("user_id, handle, verified_at").in("user_id", ids)) : [];
      return threadsOf(rows.map(recall), id, Object.fromEntries(ps.map((p) => [p.user_id, p])));
    },
    async send(to, body, listingId) { assertInApp(body); if (listingId) keep(listingId); return must(await db.from("market_messages").insert({ from_user: await me(), to_user: to, body, listing_id: listingId || null }).select().single()); },
    async wants({ q = "" } = {}) {
      let s = db.from("wants").select("*").eq("status", "active").order("created_at", { ascending: false }).limit(80);
      for (const w of String(q || "").toLowerCase().replace(/[%_]/g, "").split(/\s+/).filter(Boolean)) s = s.ilike("title", `%${w}%`);
      const rows = must(await s); for (const r of rows) seen.set(r.id, { title: r.title }); const ids = [...new Set(rows.map((r) => r.user_id))];
      const ps = ids.length ? must(await db.from("market_profiles").select("user_id, handle, rating_avg, rating_count, verified_at").in("user_id", ids)) : [];
      const by = Object.fromEntries(ps.map((x) => [x.user_id, x])); return rows.map((r) => ({ ...r, seller: by[r.user_id] || null }));
    },
    async addWant(w) { assertInApp(`${w.title} ${w.notes || ""}`); return must(await db.from("wants").insert({ ...w, user_id: await me() }).select().single()); },
    async setWant(id, status) { must(await db.from("wants").update({ status }).eq("id", id)); },
    async report(listingId, userId, reason, detail) { must(await db.from("market_reports").insert({ reporter: await me(), listing_id: listingId, user_id: userId, reason, detail: detail || null })); },
  }, box);
}
// Block someone: their listings, wanted posts, offers and messages disappear for you, and you can't write to them until you unblock.
export function withBlocks(mk, box) {
  let cur = null;
  const list = async () => (cur ||= await box.get());
  const save = async (l) => { await box.set(l); cur = l; };
  const drop = (k, who) => async (...a) => { const b = await list().catch(() => []), rows = await mk[k](...a); return b.length ? rows.filter((r) => !b.some((x) => x.id === who(r))) : rows; };
  const guard = async (id) => { if ((await list()).some((x) => x.id === id)) throw new Error("You blocked this person. Unblock them first."); };
  return { ...mk,
    feed: drop("feed", (r) => r.user_id), byUser: drop("byUser", (r) => r.user_id), wants: drop("wants", (r) => r.user_id), offers: drop("offers", (o) => (o.mine ? o.to_user : o.from_user)), inbox: drop("inbox", (t) => t.other),
    async offer(o) { await guard(o.to_user); return mk.offer(o); },
    async send(to, ...a) { await guard(to); return mk.send(to, ...a); },
    async messages(other, ...a) { return (await list()).some((x) => x.id === other) ? [] : mk.messages(other, ...a); },
    blocked: async () => [...await list()],
    async block(id, handle) { if (!id || id === await mk.me()) throw new Error("You can't block yourself."); const l = await list(); if (!l.some((x) => x.id === id)) await save([...l, { id, handle: handle || "" }].slice(-300)); },
    async unblock(id) { await save((await list()).filter((x) => x.id !== id)); },
  };
}
// The PC app (local mode) has no cloud login of its own: the Market signs in to the cloud separately, once.
export function lazyCloudMarket(cfg) {
  let db, mk;
  const client = async () => {
    if (!db) { const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
      db = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { storageKey: "vd-market-auth" } }); mk = cloudMarket(db); }
    return db;
  };
  const wrap = Object.fromEntries(["wants", "addWant", "setWant", "me", "profile", "saveProfile", "uploadPhoto", "feed", "mine", "byUser", "create", "setStatus", "offer", "offers", "respond", "messages", "inbox", "send", "report", "blocked", "block", "unblock"]
    .map((k) => [k, async (...a) => { await client(); return mk[k](...a); }]));
  return { ...wrap, pc: true, client,
    async email() { const c = await client(); return (await c.auth.getSession()).data.session?.user?.email || ""; },
    async signedIn() { const c = await client(); return !!(await c.auth.getSession()).data.session; },
    async signIn(email) { const c = await client(); const { error } = await c.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href.split("#")[0] } }); if (error) throw new Error(error.message); },
    async verify(email, token) { const c = await client(); const { error } = await c.auth.verifyOtp({ email, token, type: "email" }); if (error) throw new Error(/expired|invalid/i.test(error.message) ? "That code didn't work. Send a new one." : error.message); },
    async signOut() { const c = await client(); await c.auth.signOut(); } };
}

// Database messages → plain words.
function friendly(m) {
  if (/listings_no_repeat/.test(m)) return "You already have this up.";
  if (/listings_one_cert/.test(m)) return "That cert is already listed by someone. If it's yours, report the other listing.";
  if (/market_profiles_handle_key|duplicate key.*handle/.test(m)) return "That name is taken. Try another.";
  if (/handle_check|violates check constraint.*handle/.test(m)) return "Name: 3-20 letters, numbers or _ (lowercase).";
  if (/row-level security/.test(m)) return "The Market didn't allow that. Your profile may be missing, or they may have blocked you.";
  return m;
}

// ---------------------------------------------------------------- demo (on the phone, sample data)
export function demoMarket() {
  const K = "vd_demo_market"; const me = "demo-me";
  const st = JSON.parse(localStorage.getItem(K) || "null") || {
    profiles: { "u1": { user_id: "u1", handle: "desert_pulls", display_name: "Desert Pulls", city: "Phoenix, AZ", rating_avg: 4.9, rating_count: 31, deals: 40, verified_at: "2026-11-01" },
                "u2": { user_id: "u2", handle: "coinjar_kev", display_name: "Kev", city: "Tempe, AZ", rating_avg: 4.6, rating_count: 8, deals: 9 } },
    listings: [
      { id: "l1", user_id: "u1", title: "Stormwing Holo, Sky Realm", category: "tcg", grader: "PSA", grade: "9", cert: "", price: 510, market_value: 520, mode: "sale_trade", accepts_offers: true, meetup: true, ships: true, city: "Phoenix, AZ", notes: "Clean slab, no scratches.", photos: ["sample/stormwing.svg"], status: "active", moderation: "ok", created_at: "2026-12-20" },
      { id: "l2", user_id: "u2", title: "1921 Silver Dollar", category: "coins", grader: "NGC", grade: "MS64", price: 95, market_value: 92, mode: "sale", accepts_offers: true, meetup: true, ships: true, city: "Tempe, AZ", notes: "", photos: ["sample/silver-dollar.svg"], status: "active", moderation: "ok", created_at: "2026-12-21" },
      { id: "l3", user_id: "u1", title: "Frost Otter Holo", category: "tcg", grader: "", grade: "", price: null, market_value: 430, mode: "trade", accepts_offers: true, meetup: true, ships: false, city: "Phoenix, AZ", notes: "Looking for vintage holos.", photos: ["sample/frost-otter.svg"], status: "active", moderation: "ok", created_at: "2026-12-21" },
    ],
    offers: [], messages: [],
  };
  st.wants ||= [{ id: "w1", user_id: "u2", title: "Lantern Hare, grade 8 or better", category: "tcg", max_price: 70, will_trade: true, notes: "Can add coins to a trade", status: "active", created_at: "2026-12-21" }];
  const save = () => localStorage.setItem(K, JSON.stringify(st));
  const sellers = (rows) => rows.map((r) => ({ ...r, seller: st.profiles[r.user_id] || null, pics: r.photos || [] }));
  const flag = (l) => ["payment", "contact"].includes(offappReason(`${l.title} ${l.notes}`)) ? "Payment or contact outside the app"
    : offappReason(`${l.title} ${l.notes}`) === "phone" ? "Phone number or email in the listing"
    : /proxy|replica|reprint|fake|resealed/i.test(`${l.title} ${l.notes}`) ? "Looks like a proxy, replica or reseal"
    : l.price != null && l.market_value && l.price < 0.25 * l.market_value ? "Price is far under market" : null;
  return withBlocks({
    me: async () => me,
    async profile(uid) { return st.profiles[uid || me] || null; },
    async saveProfile(p) { if (!/^[a-z0-9_]{3,20}$/.test(p.handle || "")) throw new Error("Name: 3-20 letters, numbers or _ (lowercase).");
      if (Object.values(st.profiles).some((x) => x.handle === p.handle && x.user_id !== me)) throw new Error("That name is taken. Try another.");
      st.profiles[me] = { rating_avg: 0, rating_count: 0, deals: 0, ...st.profiles[me], ...p, user_id: me }; save(); return st.profiles[me]; },
    async uploadPhoto() { return ""; },
    async feed({ q = "", cat = "", mode = "" } = {}) {
      return sellers(st.listings.filter((l) => l.status === "active" && l.moderation === "ok" && listingHit(l, marketQ(q)) && (!cat || l.category === cat)
        && (!mode || l.mode === mode || l.mode === "sale_trade")));
    },
    async mine() { return sellers(st.listings.filter((l) => l.user_id === me && l.status !== "removed")); },
    async byUser(uid) { return sellers(st.listings.filter((l) => l.user_id === uid && l.status === "active" && l.moderation === "ok")); },
    async create(l) {
      if (!st.profiles[me]) throw new Error("Set up your market profile first (or this account is blocked)");
      if (st.listings.some((x) => x.user_id === me && x.status === "active" && x.title === l.title && (x.grade || "") === (l.grade || ""))) throw new Error("You already have this up.");
      const why = flag(l); const row = { ...l, id: "l" + Date.now(), user_id: me, status: "active", moderation: why ? "flagged" : "ok", mod_reason: why, created_at: new Date().toISOString() };
      st.listings.unshift(row); save(); return row;
    },
    async setStatus(id, status) { const l = st.listings.find((x) => x.id === id); if (l) l.status = status; save(); },
    async offer(o) { const row = { ...o, id: "o" + Date.now(), from_user: me, status: "open", created_at: new Date().toISOString() }; st.offers.unshift(row); save(); return row; },
    async offers() { return st.offers.map((o) => ({ ...o, mine: o.from_user === me, listing: st.listings.find((l) => l.id === o.listing_id), want: st.wants.find((w) => w.id === o.want_id) })); },
    async respond(id, status) { const o = st.offers.find((x) => x.id === id); if (o) o.status = status; save(); },
    async rate(o, stars, tags) { (st.reviews ||= []).push({ offer_id: o.id, reviewer: me, reviewee: o.mine ? o.to_user : o.from_user, stars, body: praise(tags), created_at: new Date().toISOString() }); save(); },
    async rated() { return (st.reviews || []).filter((r) => r.reviewer === me); },
    async ratings(uid) { return (st.reviews || []).filter((r) => r.reviewee === uid); },
    async messages(other, listingId) { return st.messages.filter((m) => [m.from_user, m.to_user].includes(other) && (!listingId || m.listing_id === listingId)).map((m) => ({ ...m, mine: m.from_user === me })); },
    async inbox() { return threadsOf(st.messages.map((m) => ({ ...m, listing: st.listings.find((l) => l.id === m.listing_id) })), me, st.profiles); },
    async send(to, body, listingId) {
      assertInApp(body);
      const m = { id: "m" + Date.now(), from_user: me, to_user: to, body, listing_id: listingId, created_at: new Date().toISOString() }; st.messages.push(m); save(); return m;
    },
    async report() { },
    async wants({ q = "" } = {}) { return st.wants.filter((w) => w.status === "active" && String(q || "").toLowerCase().split(/\s+/).filter(Boolean).every((x) => w.title.toLowerCase().includes(x))).map((w) => ({ ...w, seller: st.profiles[w.user_id] || null })); },
    async addWant(w) { if (!st.profiles[me]) throw new Error("Set up your market profile first (or this account is blocked)");
      assertInApp(`${w.title} ${w.notes || ""}`);
      const row = { ...w, id: "w" + Date.now(), user_id: me, status: "active", created_at: new Date().toISOString() }; st.wants.unshift(row); save(); return row; },
    async setWant(id, status) { const w = st.wants.find((x) => x.id === id); if (w) w.status = status; save(); },
  }, { get: async () => st.blocked || [], set: async (l) => { st.blocked = l; save(); } });
}

// ---------------------------------------------------------------- screens
// ctx: { mk, openSheet, closeSheet, toast, $, $$, CAT, picOf(item), photoBlob(item) }
let state = { q: "", cat: "", mode: "", view: "feed" };
export async function drawMarket(box, ctx) {
  const { mk, $, $$ } = ctx;
  if (!mk) { box.innerHTML = `<div class="empty"><b>Market isn't on in this version</b></div>`; return; }
  if (mk.pc && !(await mk.signedIn().catch(() => false))) return pcSignIn(box, ctx);
  const me = await mk.profile().catch(() => null);
  box.innerHTML = `<div class="mkbar">
      <input id="mkQ" placeholder="Search the market" value="${esc(state.q)}">
      <button class="btn sec small" id="mkSell">＋ Sell / trade</button></div>
    <div class="chips mkchips">${[["feed", "All"], ["sale", "For sale"], ["trade", "Trades"], ["deals", "Deals"], ["wanted", "Wanted"], ["mine", "Mine"], ["offers", "Inbox"]].map(([k, l]) =>
      `<button class="chip ${(k === "deals" ? state.view === "feed" && state.deals : k === "feed" ? state.view === "feed" && !state.mode && !state.deals : state.view === k || (state.view === "feed" && state.mode === k)) ? "on" : ""}" data-v="${k}">${l}${k === "offers" ? `<i class="mknew" id="mkNew" hidden></i>` : ""}</button>`).join("")}
      ${me ? `<button class="chip" id="mkMe">@${esc(me.handle)}</button>` : `<button class="chip" id="mkMe">Set up profile</button>`}
      ${state.view === "feed" ? `<button class="chip${state.sort ? " on" : ""}" id="mkSort" title="Sort">${SORTS[state.sort || ""]}</button>` : ""}</div>
    <div id="mkList"><div class="sub">Loading…</div></div>
    <div class="cpnote" style="margin-top:12px">Every listing is checked before it shows: cert numbers found on stolen lists, proxies, reseals and off-app payment get held. Keep offers and chat in the app.</div>`;
  if (me) marketNews(mk).then((n) => { ctx.news?.(n); const b = $("#mkNew", box); if (b) { b.hidden = !n; b.textContent = n; } }).catch(() => {});
  let t; $("#mkQ", box).oninput = (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim(); list(); }, 300); };
  $$("[data-v]", box).forEach((b) => (b.onclick = () => { const v = b.dataset.v; if (v === "sale" || v === "trade") { state.view = "feed"; state.mode = state.mode === v ? "" : v; } else if (v === "deals") { state.view = "feed"; state.deals = !state.deals; } else { state.view = v; state.mode = ""; state.deals = false; } drawMarket(box, ctx); }));
  $("#mkMe", box).onclick = () => profileSheet(ctx, () => drawMarket(box, ctx));
  const so = $("#mkSort", box); if (so) so.onclick = () => { state.sort = { "": "asc", asc: "desc", desc: "" }[state.sort || ""]; drawMarket(box, ctx); };
  $("#mkSell", box).onclick = () => pickToList(ctx);
  const list = async () => {
    const el = $("#mkList", box);
    try {
      if (state.view === "offers") return await drawOffers(el, ctx, () => drawMarket(box, ctx));
      if (state.view === "wanted") return await drawWants(el, ctx, () => drawMarket(box, ctx));
      let rows = state.view === "mine" ? await mk.mine() : await mk.feed({ q: state.q, cat: state.cat, mode: state.mode });
      // R214 Deals: only listings 5%+ under market, biggest discount first.
      if (state.view === "feed" && state.deals) rows = rows.filter((l) => dealPct(l)).sort((a, b) => dealPct(b) - dealPct(a));
      if (state.view === "feed" && state.sort) rows = sortListings(rows, state.sort);
      el.innerHTML = rows.length ? `<div class="mkgrid">${rows.map(card).join("")}</div>`
        : state.view === "feed" && state.q ? `<div class="empty"><b>No listings match "${esc(state.q)}"</b>${state.deals || state.mode ? "Try turning off the filter chips, or a" : "Try a"} shorter search, like just the card name.</div>`   // R230: a search with no hits says so
        : state.view === "feed" && state.deals ? `<div class="empty"><b>No deals right now</b>Nothing is listed 5% or more under market. Check back later.</div>`
        : `<div class="empty"><b>${state.view === "mine" ? "Nothing listed yet" : "Nothing here yet"}</b>${state.view === "mine" ? "Open an item in Inventory and tap List on Market." : "Be the first: list something you own."}</div>`;
      $$(".mkc", el).forEach((b) => (b.onclick = () => listingSheet(rows.find((r) => r.id === b.dataset.id), ctx, () => drawMarket(box, ctx))));
    } catch (e) { el.innerHTML = `<div class="sub">Market didn't load: ${esc(ctx.plain?.(e.message) ?? e.message)}</div>`; }
  };
  list();
}

// PC app: sign in to your Vault Decks account (the same one as the phone app) to use the Market here.
function pcSignIn(box, ctx) {
  const { mk, toast, $ } = ctx;
  box.innerHTML = `<div class="empty" style="text-align:left"><b>Sign in to the Market</b>Use the same email as your Vault Decks phone app. We email you a 6-digit code.
    <form id="pmF" style="margin-top:10px;display:flex;flex-direction:column;gap:8px"><input class="in" id="pmE" type="email" placeholder="you@email.com" autocomplete="email">
    <input class="in" id="pmC" inputmode="numeric" placeholder="6-digit code" maxlength="8" hidden><button class="btn" id="pmGo">Email me a code</button></form></div>`;
  let sent = false;
  $("#pmF", box).onsubmit = async (e) => {
    e.preventDefault(); const email = $("#pmE", box).value.trim(); if (!email) return;
    try {
      if (!sent) { await mk.signIn(email); sent = true; $("#pmC", box).hidden = false; $("#pmGo", box).textContent = "Sign in"; toast("Code sent. Check your email."); }
      else { await mk.verify(email, $("#pmC", box).value.trim()); toast("Signed in"); drawMarket(box, ctx); }
    } catch (err) { toast(err.message); }
  };
}

const card = (l) => `<button class="mkc" data-id="${esc(l.id)}">
  <div class="mki${l.pics?.[0] ? "" : " nopic"}"${l.pics?.[0] ? ` style="background-image:url('${esc(l.pics[0])}')"` : ""}>${l.pics?.[0] ? "" : `<span class="mkic">${tileIcon(l)}</span><small>No photo yet</small>`}${["sold", "traded"].includes(l.status) ? `<span class="mkflag">${l.status === "sold" ? "Sold" : "Traded"}</span>` : l.moderation && l.moderation !== "ok" ? `<span class="mkflag">${l.moderation === "flagged" ? "Held" : "Checking"}</span>` : ""}</div>
  <b>${esc(l.title)}</b><div class="mks">${esc([l.grader && `${l.grader} ${l.grade || ""}`, l.mode === "sale_trade" && MODES[l.mode]].filter(Boolean).join(" · "))}</div>
  <div class="mkp">${l.price != null ? `<span class="num">${money(l.price)}</span>` : `<span>${l.mode === "show" ? "Showing off" : "Trade"}</span>`}${l.market_value ? `<small class="val">mkt ${money(l.market_value)}</small>` : ""}</div>${dealTag(l)}
  ${l.seller ? `<div class="mku">@${esc(l.seller.handle)}${l.seller.verified_at ? " ✓" : ""}${l.seller.rating_count ? ` · ★${Number(l.seller.rating_avg).toFixed(1)}` : ""}</div>` : ""}</button>`;

async function listingSheet(l, ctx, back) {
  const { mk, openSheet, toast, $, $$ } = ctx; const meId = await mk.me();
  const own = l.user_id === meId, s = l.seller || {};
  openSheet(`${l.pics?.length ? `<div class="mkph">${l.pics.map((p) => `<img src="${esc(p)}" alt="">`).join("")}</div>` : ""}
    <h2 style="margin:8px 0 2px">${esc(l.title)}</h2>
    <div class="sub">${esc([l.grader && `${l.grader} ${l.grade || ""}`, l.cert && `cert ${l.cert}`, MODES[l.mode]].filter(Boolean).join(" · "))}</div>
    <div class="mkprice">${l.price != null ? `<b class="num">${money(l.price)}</b>` : `<b>Trade only</b>`}${l.market_value ? `<span class="val">market ${money(l.market_value)}</span>` : ""}${dealPct(l) ? `<span class="mkdeal">${dealPct(l)}% under market</span>` : ""}${l.accepts_offers ? `<span>offers OK</span>` : ""}</div>
    ${l.moderation === "flagged" ? `<div class="cpnote bad">Held: ${esc(l.mod_reason || "needs a look")}. Only you can see it until it's fixed.</div>` : ""}
    ${l.notes ? `<p style="white-space:pre-wrap">${esc(l.notes)}</p>` : ""}
    <div class="sub">${[l.meetup && "Meetup", l.ships && "Ships"].filter(Boolean).join(" · ")}${l.city ? ` · ${esc(l.city)}` : ""}</div>
    <button class="mkseller" id="mkSeller"><b>@${esc(s.handle || "seller")}${s.verified_at ? " ✓ verified" : ""}</b><small>${s.rating_count ? `★ ${Number(s.rating_avg).toFixed(1)} (${s.rating_count})` : "New seller"}${s.deals ? ` · ${s.deals} deals` : ""}${s.city ? ` · ${esc(s.city)}` : ""}</small></button>
    <div id="mkMore"></div>
    <div class="mkact">${own && ["sold", "traded"].includes(l.status) ? `<button class="btn sec small" data-st="active">Put it back up</button>` : own ? `<button class="btn sec small" data-st="sold">Mark sold</button><button class="btn sec small" data-st="traded">Mark traded</button><button class="btn sec small" data-st="removed">Take down</button>`
      : `${l.mode !== "show" ? `<button class="btn" id="mkOffer">${l.mode === "trade" ? "Offer a trade" : l.accepts_offers ? "Make an offer" : "Buy"}</button>` : ""}<button class="btn sec" id="mkMsg">Message</button>`}</div>
    ${own ? "" : `<div class="mksafe"><button class="linkbtn" id="mkRep">Report</button><button class="linkbtn" id="mkBlk">Block @${esc(s.handle || "seller")}</button></div>`}
    <div class="cpnote">Sales are between members. Meet in a public place, check the slab and cert in person, and keep the chat in the app.</div>`, (r) => {
    $$("[data-st]", r).forEach((b) => (b.onclick = async () => { const st = b.dataset.st; try { await mk.setStatus(l.id, st); } catch (e) { return toast(e.message); } ctx.closeSheet(); back();
      // Sold or traded on the Market: the item left your inventory too, so open Mark sold for it (it won't end up in a wheel later).
      if ((st === "sold" || st === "traded") && ctx.sellFromListing?.(l, st)) toast(st === "sold" ? "Listing closed. Save the sale for your inventory." : "Listing closed. Save what the trade was worth.");
      else toast("Updated"); }));
    $("#mkOffer", r)?.addEventListener("click", () => withProfile(ctx, () => offerSheet(l, ctx)));
    $("#mkMsg", r)?.addEventListener("click", () => withProfile(ctx, () => chatSheet(l.user_id, l, ctx)));
    $("#mkRep", r)?.addEventListener("click", () => reportSheet(l, ctx));
    $("#mkBlk", r)?.addEventListener("click", () => blockSheet(l.user_id, s.handle, ctx, back));
    $("#mkSeller", r).onclick = () => storeSheet(l.user_id, ctx, back);
    // R237: "More from @seller": a small row of their other listings, loaded after the sheet opens.
    if (!own) mk.byUser(l.user_id).then((rows) => { const more = moreFrom(rows, l.id), box = $("#mkMore", r); if (!more.length || !box?.isConnected) return;
      box.innerHTML = `<div class="mkmorehd">More from @${esc(s.handle || "seller")}</div><div class="mkmore">${more.map(card).join("")}</div>`;
      $$(".mkc", box).forEach((b) => (b.onclick = () => listingSheet(more.find((x) => x.id === b.dataset.id), ctx, back))); }).catch(() => {});
  });
}
export const moreFrom = (rows, id, n = 6) => (rows || []).filter((x) => x && x.id !== id && (x.status ?? "active") === "active").slice(0, n);

async function storeSheet(uid, ctx, back) {
  const { mk, openSheet, $$ } = ctx;
  const [p, rows, rv] = await Promise.all([mk.profile(uid), mk.byUser(uid), mk.ratings(uid).catch(() => [])]);
  if (!p) return ctx.toast("Seller not found");
  const own = uid === await mk.me();
  openSheet(`<div class="mkban" style="${p.banner ? `background-image:url('${esc(p.banner)}');` : ""}${p.accent ? `--acc:${esc(p.accent)};` : ""}"></div>
    <div class="mkhead"><div class="mkav"${p.avatar ? ` style="background-image:url('${esc(p.avatar)}')"` : ""}>${p.avatar ? "" : esc((p.display_name || p.handle)[0].toUpperCase())}</div>
      <div><b>${esc(p.display_name || p.handle)}${p.verified_at ? " ✓" : ""}</b><div class="sub">@${esc(p.handle)}${p.city ? ` · ${esc(p.city)}` : ""}</div>
      <div class="sub">${p.rating_count ? `★ ${Number(p.rating_avg).toFixed(1)} (${p.rating_count})` : "New seller"}${p.deals ? ` · ${p.deals} deals` : ""}</div>${topPraise(rv).length ? `<div class="sub">${topPraise(rv).slice(0, 3).map(([x, n]) => `${x} (${n})`).join(" · ")}</div>` : ""}</div></div>
    ${p.bio ? `<p>${esc(p.bio)}</p>` : ""}
    <div class="mkgrid">${rows.map(card).join("") || `<div class="sub">Nothing listed right now.</div>`}</div>${own ? "" : `<div class="mksafe"><button class="linkbtn" id="stRep">Report</button><button class="linkbtn" id="stBlk">Block @${esc(p.handle)}</button></div>`}`,
    (r) => { $$(".mkc", r).forEach((b) => (b.onclick = () => listingSheet(rows.find((x) => x.id === b.dataset.id), ctx, back)));
      ctx.$("#stRep", r)?.addEventListener("click", () => reportSheet({ id: null, user_id: uid, title: `@${p.handle}` }, ctx)); ctx.$("#stBlk", r)?.addEventListener("click", () => blockSheet(uid, p.handle, ctx, back)); });
}

// Offers, posts and chats need a market profile. Ask for it first, then carry on, so nobody types a whole form for nothing.
async function withProfile(ctx, go) {
  let p; try { p = await ctx.mk.profile(); } catch (e) { return ctx.toast(/fetch|load failed|network/i.test(e.message) ? "No connection right now." : e.message); }
  p ? go() : profileSheet(ctx, go);
}

// One tap, one send: the button is off while it's sending, and stays off once its sheet is closing.
export const once = (fn) => async (e) => { const b = e?.currentTarget; if (b?.disabled) return; if (b) b.disabled = true; try { await fn(e); } finally { const sh = b?.closest?.("#sheet"); if (b && (!sh || sh.classList.contains("on"))) b.disabled = false; } };
function offerSheet(l, ctx) {
  const { mk, openSheet, toast, $ } = ctx;
  const trade = l.mode === "trade", hint = offerHint(l.price, l.market_value);
  openSheet(`<h2 style="margin:0 0 6px">${trade ? "Offer a trade" : "Make an offer"}</h2><div class="sub" style="margin-bottom:8px">${esc(l.title)}${l.price != null ? ` · asking ${money(l.price)}` : ""}</div>
    ${trade ? "" : `<label>Your price</label><input id="ofCash" inputmode="decimal" placeholder="${l.price ?? ""}" value="${l.accepts_offers ? "" : l.price ?? ""}">
      ${l.price ? `<div class="chips" style="margin:6px 0">${[1, 0.95, 0.9, 0.85].map((f) => `<button class="chip" data-p="${Math.round(l.price * f)}">${f === 1 ? "Full" : Math.round((1 - f) * 100) + "% off"} ${money(Math.round(l.price * f))}</button>`).join("")}</div>` : ""}`}
    ${l.mode !== "sale" ? `<label>${trade ? "What you'd trade" : "Add a trade (optional)"}</label><textarea id="ofTrade" rows="2" placeholder="e.g. PSA 9 Blastoise + $50"></textarea>` : ""}
    <label>Note (optional)</label><input id="ofMsg" maxlength="600" placeholder="Can meet this weekend">
    <button class="btn" id="ofGo" style="margin-top:10px">Send offer</button>
    ${hint && !trade ? `<div class="cpnote">${esc(hint)}</div>` : ""}`, (r) => {
    r.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { $("#ofCash", r).value = b.dataset.p; }));
    $("#ofGo", r).onclick = once(async () => {
      const cash = cashOf($("#ofCash", r)?.value), tt = $("#ofTrade", r)?.value.trim() || null;
      if (!cash && !tt) return toast(trade ? "Say what you'd trade" : "Enter a price");
      try { await mk.offer({ listing_id: l.id, to_user: l.user_id, kind: cash && tt ? "cash_trade" : tt ? "trade" : "cash", cash, trade_text: tt, message: $("#ofMsg", r).value.trim() || null });
        toast("Offer sent"); ctx.closeSheet(); } catch (e) { toast(e.message); }
    });
  });
}

// Wanted: what people are hunting. "I have this" sends them an offer tied to their post.
// Wanted board: which of your in-hand items fit a post ("Base Set Blastoise PSA 8 or better"). Every name word (whole word, so Mew isn't Mewtwo) must be in the
// item's title / set / variant; a grade in the post must match the grader, and "+", "or better", "and up" mean that grade or higher.
const GR = { psa: "psa", cgc: "cgc", bgs: "bgs", beckett: "bgs", bvg: "bgs", sgc: "sgc", tag: "tag", ace: "ace" };
export function wantMatches(want, items) {
  let t = String(want?.title || "").toLowerCase().replace(/\betb\b/g, "elite trainer box").replace(/\bbb\b/g, "booster box");
  let need = null;
  const g = t.match(/\b(psa|cgc|bgs|beckett|bvg|sgc|tag|ace)\s*(\d+(?:\.\d)?)\s*(\+|or better|or higher|and up|and higher)?/);
  if (g) { need = { grader: GR[g[1]], grade: Number(g[2]), up: !!g[3] }; t = t.replace(g[0], " "); }
  const words = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((w) => w && !/^(or|and|any|better|higher|the|with|for|card|cards|wanted|looking|need|a|an|of)$/.test(w));
  if (!words.length) return [];
  return (items || []).filter((i) => {
    if (i.owner || i.status !== "in_hand" || i.attributes?.plan === "pc") return false;
    const hay = new Set(`${i.title} ${i.set_name || ""} ${i.variant || ""} ${i.card_number || ""}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/));
    if (!words.every((w) => hay.has(w))) return false;
    if (!need) return true;
    const ig = GR[String(i.grader || "").toLowerCase().split(/[\s/]/)[0]], n = parseFloat(String(i.grade || "").replace(/[^\d.]/g, ""));
    return ig === need.grader && n > 0 && (need.up ? n >= need.grade : n === need.grade);
  });
}

// "I have this" price note: compare their max with what your copy is worth, so you don't sell under market by accident.
export function haveHint(maxPrice, item) {
  const m = Number(item?.market) * (Number(item?.qty) || 1), mx = Number(maxPrice);
  if (!(m > 0)) return "";
  if (!(mx > 0)) return `Yours is worth about ${money(Math.round(m))}.`;
  if (mx < m * 0.9) return `Their max ${money(mx)} is under what yours is worth (${money(Math.round(m))}). Counter higher or offer a trade.`;
  return `Their max ${money(mx)} covers what yours is worth (${money(Math.round(m))}).`;
}

async function drawWants(el, ctx, back) {
  const { mk, openSheet, toast, $, $$ } = ctx; const [rows, meId] = await Promise.all([mk.wants({ q: state.q }), mk.me()]);
  el.innerHTML = `<button class="btn sec small" id="wtAdd" style="margin-bottom:10px">＋ Post what you're hunting</button>` + (rows.length ? rows.map((w) => `<div class="mkoff"><div><b>${esc(w.title)}</b>
      <div class="sub">${[w.max_price != null && `up to ${money(w.max_price)}`, w.will_trade && "will trade"].filter(Boolean).join(" · ")}${w.notes ? ` · ${esc(w.notes)}` : ""}</div>
      <div class="sub">@${esc(w.seller?.handle || "member")}${w.seller?.verified_at ? " ✓" : ""}${w.seller?.rating_count ? ` · ★${Number(w.seller.rating_avg).toFixed(1)}` : ""}</div>
      ${(() => { if (w.user_id === meId) return ""; const m = wantMatches(w, ctx.items?.() || []); return m.length ? `<div class="sub mkhave">✅ You have ${m.length}: ${m.slice(0, 3).map((i) => esc([i.title, [i.grader, i.grade].filter(Boolean).join(" ")].filter(Boolean).join(" "))).join(", ")}${m.length > 3 ? "…" : ""}</div>` : ""; })()}</div>
      <div class="mkoa">${w.user_id === meId ? `<button class="btn sec small" data-wf="${w.id}">Found it</button>` : `<button class="btn small" data-wh="${w.id}">I have this</button><div><button class="linkbtn" data-wr="${w.id}" aria-label="Report this post">Report</button><button class="linkbtn" data-wb="${w.id}" aria-label="Block this member">Block</button></div>`}</div></div>`).join("")
    : `<div class="empty"><b>No one's hunting yet</b>Post what you're looking for and sellers come to you.</div>`);
  $("#wtAdd", el).onclick = () => withProfile(ctx, () => openSheet(`<h2 style="margin:0 0 6px">What are you hunting?</h2>
      <label>Item</label><input id="wtT" maxlength="140" placeholder="Base Set Blastoise PSA 8+">
      <label>Up to (optional)</label><input id="wtP" inputmode="decimal" placeholder="$650">
      <label class="ck"><input type="checkbox" id="wtTr" checked> Open to trades</label>
      <label>Notes</label><input id="wtN" maxlength="600" placeholder="Any language, centered only">
      <button class="btn" id="wtGo" style="margin-top:10px">Post it</button>`, (r) => {
    $("#wtGo", r).onclick = once(async () => {
      const title = $("#wtT", r).value.trim(); if (title.length < 3) return toast("Say what you're hunting");
      try { await mk.addWant({ title, max_price: Number(String($("#wtP", r).value).replace(/[$,]/g, "")) || null, will_trade: $("#wtTr", r).checked, notes: $("#wtN", r).value.trim() || null });
        toast("Posted"); ctx.closeSheet(); back(); } catch (e) { toast(e.message); }
    });
  }));
  $$("[data-wf]", el).forEach((b) => (b.onclick = once(async () => { try { await mk.setWant(b.dataset.wf, "found"); toast("Nice. Marked found."); back(); } catch (e) { toast(e.message); } })));
  $$("[data-wr]", el).forEach((b) => (b.onclick = () => { const w = rows.find((x) => x.id === b.dataset.wr); reportSheet({ id: null, user_id: w.user_id, title: `Wanted post: ${w.title}`, note: `Wanted post ${w.id}: ${w.title}. ` }, ctx); }));
  $$("[data-wb]", el).forEach((b) => (b.onclick = () => { const w = rows.find((x) => x.id === b.dataset.wb); blockSheet(w.user_id, w.seller?.handle, ctx, back); }));
  $$("[data-wh]", el).forEach((b) => (b.onclick = () => withProfile(ctx, () => {
    const w = rows.find((x) => x.id === b.dataset.wh), have = wantMatches(w, ctx.items?.() || []).slice(0, 6);
    openSheet(`<h2 style="margin:0 0 4px">I have this</h2><div class="sub" style="margin-bottom:8px">${esc(w.title)}${w.max_price != null ? ` · up to ${money(w.max_price)}` : ""}</div>
      ${have.length ? `<label>Which one?</label><div class="chips" id="whPick" style="margin:2px 0 6px">${have.map((i, k) => `<button class="chip${k ? "" : " on"}" data-k="${k}">${esc([i.title, [i.grader, i.grade].filter(Boolean).join(" ")].filter(Boolean).join(" "))}</button>`).join("")}</div><div class="cpnote" id="whHint"></div>` : ""}
      <label>Your price</label><input id="whC" inputmode="decimal" value="${w.max_price ?? ""}">
      ${w.will_trade ? `<label>Or a trade you want for it</label><input id="whT" maxlength="600" placeholder="e.g. their PSA 9 Venusaur">` : ""}
      <label>Note</label><input id="whM" maxlength="600" placeholder="Grade, condition, can meet Saturday">
      <button class="btn" id="whGo" style="margin-top:10px">Send to @${esc(w.seller?.handle || "them")}</button>`, (r) => {
      const pick = (k) => { const i = have[k]; if (!i) return; r.querySelectorAll("#whPick [data-k]").forEach((x) => x.classList.toggle("on", x.dataset.k === String(k)));
        $("#whM", r).value = [listingTitle(i), [i.grader, i.grade].filter(Boolean).join(" ")].filter(Boolean).join(" · ").slice(0, 600); $("#whHint", r).textContent = haveHint(w.max_price, i);
        if (!$("#whC", r).value && Number(i.market) > 0) $("#whC", r).value = Math.round(Number(i.market)); };
      r.querySelectorAll("#whPick [data-k]").forEach((x) => (x.onclick = () => pick(Number(x.dataset.k))));
      pick(0);
      $("#whGo", r).onclick = once(async () => {
        const cash = cashOf($("#whC", r).value), tt = $("#whT", r)?.value.trim() || null;
        if (!cash && !tt) return toast("Enter a price or a trade");
        try { await mk.offer({ want_id: w.id, to_user: w.user_id, kind: cash && tt ? "cash_trade" : tt ? "trade" : "cash", cash, trade_text: tt, message: $("#whM", r).value.trim() || null });
          toast("Sent. It's in your Offers."); ctx.closeSheet(); } catch (e) { toast(e.message); }
      });
    });
  })));
}

async function drawOffers(el, ctx, back) {
  const { mk, toast, $$ } = ctx; const [rows, threads, meId, rated] = await Promise.all([mk.offers(), mk.inbox(), mk.me(), mk.rated().catch(() => null)]), seen = seenOf(meId);
  const label = { open: "Waiting", accepted: "Accepted", declined: "Declined", withdrawn: "Withdrawn", done: "Done" }, dot = `<i class="mknew">New</i>`;
  const names = Object.fromEntries(threads.map((t) => [t.other, t.handle]));
  el.innerHTML = (threads.length ? `<div class="mkmorehd">Messages</div>${threads.map((t) => `<button class="mkoff mkthr" data-t="${esc(t.other)}"><div><b>@${esc(t.handle)}${t.verified ? " ✓" : ""}${later(t.inAt, seen[t.other]) ? " " + dot : ""}</b>
      <div class="sub mkone">${t.mine ? "You: " : ""}${esc(t.body)}</div>${t.listing ? `<div class="sub mkone">${esc(t.listing.title)}</div>` : ""}</div><small>${ago(t.at)}</small></button>`).join("")}` : "")
    + (rows.length ? `<div class="mkmorehd">Offers</div>${rows.map((o) => `<div class="mkoff"><div><b>${esc(o.listing?.title || o.want?.title || "Item")}${freshOffer(o, seen) ? " " + dot : ""}</b>
      <div class="sub">${o.mine ? "You offered" : `Offer to you${names[o.from_user] ? ` from @${esc(names[o.from_user])}` : ""}`}: ${[o.cash && money(o.cash), o.trade_text && esc(o.trade_text)].filter(Boolean).join(" + ")}${o.message ? ` · "${esc(o.message)}"` : ""}</div>
      <div class="sub">${label[o.status]}</div></div>
      <div class="mkoa">${o.status === "open" ? (o.mine ? `<button class="btn sec small" data-o="${o.id}" data-s="withdrawn">Withdraw</button>`
        : `<button class="btn small" data-o="${o.id}" data-s="accepted">Accept</button><button class="btn sec small" data-o="${o.id}" data-s="declined">Decline</button>`) : ""}
        ${rated && ["accepted", "done"].includes(o.status) ? ((r) => r ? `<small>You gave ★${r.stars}</small>` : `<button class="btn small" data-rate="${o.id}">Rate</button>`)(rated.find((r) => r.offer_id === o.id)) : ""}
        <button class="btn sec small" data-chat="${o.mine ? o.to_user : o.from_user}" data-k="${o.id}">Chat</button></div></div>`).join("")}` : "")
    || `<div class="empty"><b>Nothing here yet</b>Messages and offers you send and get show up here.</div>`;
  // Offers count as seen once they've been on screen.
  for (const o of rows) sawIt(meId, "offers", offerAt(o));
  marketNews(mk).then((n) => ctx.news?.(n)).catch(() => {});
  $$("[data-o]", el).forEach((b) => (b.onclick = async () => { b.disabled = true; const o = rows.find((x) => x.id === b.dataset.o), yes = b.dataset.s === "accepted";
    try { await mk.respond(o.id, b.dataset.s); let shut = false; if (yes && o.listing_id) shut = await mk.setStatus(o.listing_id, o.kind === "trade" ? "traded" : "sold").then(() => true, () => false);   // one item, one buyer
      const got = yes && o.want_id && o.want && await mk.setWant(o.want_id, "found").then(() => true, () => false);   // you found it: nobody else needs to write
      toast(yes ? `Accepted${shut ? " and your listing is closed" : got ? " and your wanted post is closed" : ""}. Set up the meetup or shipping in chat.` : "Updated", yes ? 5000 : undefined); back(); if (shut && o.listing) ctx.sellFromListing?.({ ...o.listing, price: cashOf(o.cash) ?? o.listing.price }, o.kind === "trade" ? "traded" : "sold"); } catch (e) { b.disabled = false; toast(e.message); } }));
  $$("[data-t]", el).forEach((b) => (b.onclick = () => chatSheet(b.dataset.t, threads.find((t) => t.other === b.dataset.t)?.listing, ctx, back)));
  $$("[data-rate]", el).forEach((b) => (b.onclick = () => rateSheet(rows.find((o) => o.id === b.dataset.rate), names, ctx, back)));
  $$("[data-chat]", el).forEach((b) => (b.onclick = () => chatSheet(b.dataset.chat, rows.find((o) => o.id === b.dataset.k)?.listing, ctx, back)));
}
const ago = (at) => { const m = Math.max(0, (Date.now() - Date.parse(at)) / 60000); return m < 1 ? "now" : m < 60 ? `${Math.floor(m)}m` : m < 1440 ? `${Math.floor(m / 60)}h` : m < 10080 ? `${Math.floor(m / 1440)}d` : new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" }); };

function rateSheet(o, names, ctx, back) {
  const { mk, openSheet, closeSheet, toast, $, $$ } = ctx, who = names[o.mine ? o.to_user : o.from_user]; let stars = 0; const tags = new Set();
  openSheet(`<h2 style="margin:0 0 2px">How did it go?</h2><div class="sub">${esc(o.listing?.title || o.want?.title || "Your deal")}${who ? ` with @${esc(who)}` : ""}</div>
    <div class="mkstars" role="radiogroup" aria-label="Stars">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="radio" aria-checked="false" aria-label="${n} star${n > 1 ? "s" : ""}" data-n="${n}">★</button>`).join("")}</div>
    <div class="chips" id="rtT">${PRAISE.map((x) => `<button type="button" class="chip" data-x="${x}">${x}</button>`).join("")}</div>
    <button class="btn" id="rtGo" disabled>Send rating</button><div class="cpnote">Rate after you have the item or the money. It shows on their profile and can't be changed.</div>`, (r) => {
    $$("[data-n]", r).forEach((b) => (b.onclick = () => { stars = +b.dataset.n; $$("[data-n]", r).forEach((x) => { x.classList.toggle("on", +x.dataset.n <= stars); x.setAttribute("aria-checked", +x.dataset.n === stars); }); $("#rtGo", r).disabled = false; }));
    $$("[data-x]", r).forEach((b) => (b.onclick = () => { const x = b.dataset.x; tags.has(x) ? tags.delete(x) : tags.add(x); b.classList.toggle("on", tags.has(x)); }));
    $("#rtGo", r).onclick = async (e) => { e.target.disabled = true; try { await mk.rate(o, stars, [...tags]); closeSheet(); toast("Rating sent ✓"); back(); } catch (x) { e.target.disabled = false; toast(/duplicate|unique/i.test(x.message) ? "You already rated this deal" : x.message, 5000); } };
  });
}
// Everything between you and one person, whichever item it was about. Looks for new messages every 8 seconds while it's open.
async function chatSheet(other, l, ctx, back) {
  const { mk, openSheet, toast, $ } = ctx; const [p, meId] = await Promise.all([mk.profile(other).catch(() => null), mk.me()]);
  let timer, last = "";
  openSheet(`<h2 style="margin:0 0 2px">@${esc(p?.handle || "member")}</h2>${l ? `<div class="sub">${esc(l.title)}</div>` : ""}
    <div class="asklog" id="chLog"><div class="sub">Loading…</div></div><form class="askf" id="chF"><input id="chQ" maxlength="1000" placeholder="Message" aria-label="Message" autocomplete="off"><button class="btn small">Send</button></form>
    <div class="mksafe"><button class="linkbtn" id="chRep">Report</button><button class="linkbtn" id="chBlk">Block</button></div>`, (r) => {
    const log = $("#chLog", r);
    const draw = async () => {
      const ms = await mk.messages(other); if (!log.isConnected) return;
      const key = ms.map((m) => m.id).join(); if (key === last && ms.length) return; last = key;
      const low = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
      log.innerHTML = ms.map((m) => `<div class="${m.mine ? "askme" : "askbot"}">${esc(m.body)}</div>`).join("") || `<div class="sub">Say hi. Keep payment and contact in the app.</div>`;
      if (low || ms.at(-1)?.mine) log.scrollTop = 1e9;
      sawIt(meId, other, ms.filter((m) => !m.mine).at(-1)?.created_at);
    };
    $("#chRep", r).onclick = () => reportSheet({ id: null, user_id: other, title: `@${p?.handle || "member"}` }, ctx);
    $("#chBlk", r).onclick = () => blockSheet(other, p?.handle, ctx);
    let busy = false;
    $("#chF", r).onsubmit = async (e) => { e.preventDefault(); const q = $("#chQ", r), v = q.value.trim(); if (!v || busy) return; busy = true;
      try { await mk.send(other, v, l?.id); q.value = ""; await draw(); } catch (err) { toast(err.message); } finally { busy = false; } };
    draw().catch((e) => { if (log.isConnected) log.innerHTML = `<div class="sub">Messages didn't load: ${esc(ctx.plain?.(e.message) ?? e.message)}</div>`; });
    timer = setInterval(() => { if (!log.isConnected) clearInterval(timer); else if (!document.hidden) draw().catch(() => {}); }, 8000);
  }, { onClose: () => { clearInterval(timer); back?.(); } });
}

function blockSheet(uid, handle, ctx, back) {
  const { mk, openSheet, toast, $ } = ctx;
  openSheet(`<h2 style="margin:0 0 6px">Block @${esc(handle || "member")}?</h2><div class="sub">You won't see their listings, posts, offers or messages. They aren't told. Undo it any time in your market profile.</div>
    <button class="btn" id="bkGo" style="margin-top:12px">Block</button><button class="btn sec small" id="bkNo">Cancel</button>`, (r) => {
    $("#bkNo", r).onclick = () => ctx.closeSheet();
    $("#bkGo", r).onclick = once(async () => { try { await mk.block(uid, handle); ctx.closeSheet(); toast("Blocked"); (back || ctx.refreshMarket)?.(); } catch (e) { toast(e.message); } });
  });
}

function reportSheet(l, ctx) {
  const { mk, openSheet, toast, $ } = ctx;
  openSheet(`<h2 style="margin:0 0 6px">Report</h2><div class="sub">${esc(l.title)}</div>
    <div class="chips" style="margin:8px 0">${REASONS.map(([k, t]) => `<button class="chip" data-r="${k}">${t}</button>`).join("")}</div>
    <textarea id="rpD" rows="2" maxlength="600" placeholder="What's wrong? (optional)"></textarea><button class="btn" id="rpGo" style="margin-top:8px">Send report</button>
    <div class="cpnote">Three reports from different members takes a listing down until we look at it.</div>`, (r) => {
    let why = ""; r.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => { why = b.dataset.r; r.querySelectorAll("[data-r]").forEach((x) => x.classList.toggle("on", x === b)); }));
    $("#rpGo", r).onclick = once(async () => { if (!why) return toast("Pick a reason"); try { await mk.report(l.id, l.user_id, why, ((l.note || "") + $("#rpD", r).value.trim()).slice(0, 600)); toast("Thanks. We'll take a look."); ctx.closeSheet(); } catch (e) { toast(e.message); } });
  });
}

export async function profileSheet(ctx, done) {
  const { mk, openSheet, toast, $ } = ctx; const p = (await mk.profile().catch(() => null)) || {};
  openSheet(`<h2 style="margin:0 0 6px">${p.handle ? "Your store page" : "Set up your market profile"}</h2>
    <div class="sub" style="margin-bottom:8px">This is what buyers and traders see.</div>
    <label>Name (your @)</label><input id="pfH" value="${esc(p.handle || "")}" placeholder="pallet_town_pulls" autocapitalize="none" ${p.handle ? `readonly title="Your @ stays the same so people can find you"` : ""}>
    <label>Display name</label><input id="pfN" value="${esc(p.display_name || "")}" placeholder="Pallet Town Pulls">
    <label>City</label><input id="pfC" value="${esc(p.city || "")}" placeholder="Phoenix, AZ">
    <label>About</label><textarea id="pfB" rows="2" maxlength="300" placeholder="What you collect, what you're hunting">${esc(p.bio || "")}</textarea>
    <label>Color</label><input id="pfA" type="color" value="${esc(p.accent || "#3b82f6")}">
    ${p.handle ? "" : `<label class="ck"><input type="checkbox" id="pfT"> <span>I'm 18 or older and agree to the <a href="terms.html" target="_blank">Terms</a>: no fakes, no scams, no abuse</span></label>`}
    <button class="btn" id="pfGo" style="margin-top:10px">Save</button><div id="pfBk"></div>
    <div class="cpnote">One profile per person. Ratings come only from finished deals.</div>`, (r) => {
    const drawBk = async () => { const l = await mk.blocked().catch(() => []), el = $("#pfBk", r); if (!el) return;
      el.innerHTML = l.length ? `<label>Blocked</label>${l.map((x) => `<div class="mkoff"><b>@${esc(x.handle || "member")}</b><button type="button" class="btn sec small" data-ub="${esc(x.id)}">Unblock</button></div>`).join("")}` : "";
      el.querySelectorAll("[data-ub]").forEach((b) => (b.onclick = async () => { try { await mk.unblock(b.dataset.ub); toast("Unblocked"); drawBk(); if (p.handle) done?.(); } catch (e) { toast(e.message); } })); };
    drawBk();
    $("#pfGo", r).onclick = once(async () => {
      if (!p.handle && !$("#pfT", r).checked) return toast("Agree to the Terms first");
      try { await mk.saveProfile({ handle: $("#pfH", r).value.trim().toLowerCase(), display_name: $("#pfN", r).value.trim(), city: $("#pfC", r).value.trim(), bio: $("#pfB", r).value.trim(), accent: $("#pfA", r).value });
        toast("Saved"); ctx.closeSheet(); done?.(); } catch (e) { toast(e.message); }
    });
  });
}

// Market search: words in any order. Grader names and grades ("psa 10", "cgc 9.5") check the listing's grader/grade;
// every other word must be in the title. Same rules for the cloud feed (one ilike per word), PC and demo.
const GRADER_W = /^(psa|bgs|beckett|bvg|cgc|sgc|tag|ace|hga|ngc|pcgs|anacs|cbcs)$/;
export function marketQ(q) {
  const words = String(q || "").toLowerCase().replace(/[%_]/g, "").split(/\s+/).filter(Boolean);
  // A number right after a grader is its grade ("psa 10", "ngc 64"); coin grades can be typed whole ("ms64", "pf70").
  const isGrade = (w, i) => GRADER_W.test(w) || /^(ms|pr|pf|sp)\d{1,2}$/.test(w) || (/^\d{1,2}(\.5)?$/.test(w) && GRADER_W.test(words[i - 1] || ""));
  // R231: plurals match the singular ("charizards", "morgans", "booster boxes"): matching is by part of the title, so the trimmed word still finds plurals.
  const stem = (w) => w.length > 4 && /(x|ch|sh)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && /[^su]s$/.test(w) ? w.slice(0, -1) : w;
  return { title: words.filter((w, i) => !isGrade(w, i)).map(stem), grade: words.filter((w, i) => isGrade(w, i)) };
}
export function listingHit(l, mq) {
  const t = String(l.title || "").toLowerCase(), g = String(l.grader || "").toLowerCase().replace("beckett", "bgs").replace("bvg", "bgs"), gr = String(l.grade || "").replace(/[^\d.]/g, "");
  return mq.title.every((w) => t.includes(w)) && mq.grade.every((w) => /^[a-z]*[\d.]+$/.test(w) ? gr === w.replace(/^[a-z]+/, "") : g === w.replace("beckett", "bgs").replace("bvg", "bgs") || t.includes(w));
}
// "＋ Sell / trade": pick one of your in-hand items (search by name, set, number, cert), then the List on Market form.
export function sellable(items, q = "") {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  return (items || []).filter((i) => !i.owner && (i.status === "in_hand" || i.status === "listed") && i.attributes?.plan !== "pc")
    .filter((i) => { const hay = `${i.title} ${i.set_name || ""} ${i.card_number || ""} ${i.grader || ""} ${i.grade || ""} ${i.cert || ""}`.toLowerCase(); return words.every((w) => hay.includes(w)); })
    .sort((a, b) => (Number(b.market) || 0) - (Number(a.market) || 0));
}
function pickToList(ctx) {
  const { openSheet, $ } = ctx;
  if (!ctx.items) return ctx.toast("Open any item in Inventory and tap List on Market");
  openSheet(`<h2 style="margin:0 0 6px">What are you selling?</h2><input id="pkQ" placeholder="Search your items: name, set, cert" autocomplete="off"><div id="pkL" style="margin-top:8px"></div>`, (r) => {
    const draw = () => {
      const rows = sellable(ctx.items(), $("#pkQ", r).value), show = rows.slice(0, 30);
      $("#pkL", r).innerHTML = show.length ? show.map((i, k) => `<button class="mkoff" data-k="${k}" style="width:100%;text-align:left"><div><b>${esc(i.title)}</b><div class="sub">${esc([i.set_name, [i.grader, i.grade].filter(Boolean).join(" ")].filter(Boolean).join(" · "))}</div></div><div class="num">${i.market ? money(Math.round(i.market)) : ""}</div></button>`).join("")
        + (rows.length > show.length ? `<div class="cpnote">${rows.length - show.length} more: type to narrow it down.</div>` : "")
        : `<div class="empty">Nothing in hand matches. My collection items aren't listed here: move them out first to sell.</div>`;
      r.querySelectorAll("#pkL [data-k]").forEach((b) => (b.onclick = () => { ctx.closeSheet(); listOnMarket(show[Number(b.dataset.k)], ctx); }));
    };
    $("#pkQ", r).oninput = draw; draw(); setTimeout(() => $("#pkQ", r)?.focus(), 50);
  });
}

// Listing title from a saved item: listings have no set / number / language columns, so a bare "Mew V" would leave buyers
// guessing which printing. Add what the title doesn't already say: set (skipped when most of its words are in the title),
// card number, and the language when it isn't English. Max 140 (the database limit).
export function listingTitle(item) {
  const title = String(item?.title || "").trim(), low = title.toLowerCase();
  const words = (s) => String(s || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^(pokemon|the|and|set)$/.test(w));
  const parts = [title];
  const sw = words(item?.set_name);
  if (sw.length && sw.filter((w) => low.includes(w)).length / sw.length < 0.7) parts.push(String(item.set_name).trim());
  const num = String(item?.card_number ?? item?.number ?? "").trim();
  if (num && !low.includes(num.toLowerCase())) parts.push(/^\d/.test(num) ? "#" + num : num);
  const lang = String(item?.language || "").trim(), ll = lang.toLowerCase();
  const foreign = lang && !/^(en|eng|english)$/i.test(lang);
  const said = { jp: "japanese", ja: "japanese", jpn: "japanese", cn: "chinese", zh: "chinese", kr: "korean", ko: "korean" }[ll] || ll;
  const hay = parts.join(" ").toLowerCase(), code = { japanese: "jp", chinese: "cn", korean: "kr" }[said.split(" ").pop()];
  if (foreign && !hay.includes(said.split(" ").pop()) && !(code && new RegExp("\\b" + code + "\\b").test(hay))) parts.push(/^(jp|ja|jpn)$/i.test(lang) ? "Japanese" : /^(cn|zh)$/i.test(lang) ? "Chinese" : /^(kr|ko)$/i.test(lang) ? "Korean" : lang);
  return parts.filter(Boolean).join(" · ").slice(0, 140);
}

// From an Inventory item: price, mode, meetup/ship, notes → listing (photo copied to the public market folder).
export async function listOnMarket(item, ctx) {
  const { mk, openSheet, toast, $ } = ctx;
  if (!mk) return toast("Market isn't on in this version");
  if (mk.pc && !(await mk.signedIn().catch(() => false))) { toast("Sign in to the Market first (Market → For sale)"); return; }
  if (!(await mk.profile().catch(() => null))) return profileSheet(ctx, () => listOnMarket(item, ctx));
  if (item.attributes?.plan === "pc") return toast("That's in My collection. Move it out of My collection to sell or trade it (you can still show it off).");
  openSheet(`<h2 style="margin:0 0 4px">List on Market</h2><div class="sub" style="margin-bottom:8px">${esc(item.title)}${item.market ? ` · market ${money(item.market)}` : ""}</div>
    <div class="chips" id="lmMode">${Object.entries(MODES).map(([k, t]) => `<button class="chip ${k === "sale" ? "on" : ""}" data-m="${k}">${t}</button>`).join("")}</div>
    <label>Title</label><input id="lmT" maxlength="140" value="${esc(listingTitle(item))}">
    <label>Price</label><input id="lmP" inputmode="decimal" value="${item.market ? Math.round(item.market) : ""}">
    <label class="ck"><input type="checkbox" id="lmO" checked> Take offers</label>
    <label class="ck"><input type="checkbox" id="lmMt" checked> Meetup</label><label class="ck"><input type="checkbox" id="lmSh" checked> Ships</label>
    <label>Notes</label><textarea id="lmN" rows="2" maxlength="1000" placeholder="Condition, what you'd trade for"></textarea>
    <button class="btn" id="lmGo" style="margin-top:10px">List it</button>
    <div class="cpnote">Checked before it goes live. Keep payment and contact info out of the notes.</div>`, (r) => {
    let mode = "sale";
    r.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { mode = b.dataset.m; r.querySelectorAll("[data-m]").forEach((x) => x.classList.toggle("on", x === b)); $("#lmP", r).disabled = mode === "trade" || mode === "show"; }));
    $("#lmGo", r).onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = "Listing…";
      try {
        assertInApp($("#lmN", r).value);   // said now, not after it was sent and held. Titles are left to the server: a "Bitcoin" coin is a real item
        let photos = [];
        const off = ctx.picOf(item);
        if (off && /^https?:/.test(off) && !/token=|\/sign\//.test(off)) photos = [off];
        else { const blob = await ctx.photoBlob(item).catch(() => null); if (blob) { const path = await mk.uploadPhoto(blob); if (path) photos = [path]; } }
        const price = mode === "trade" || mode === "show" ? null : cashOf($("#lmP", r).value);
        if (mode === "sale" && !price) throw new Error("Type a price, like 25");
        const row = await mk.create({ item_id: mk.pc ? null : item.id || null, title: ($("#lmT", r).value.trim() || listingTitle(item)).slice(0, 140), category: item.category || null, grader: item.grader || null, grade: item.grade || null,
          cert: item.cert || null, photos, price, mode, accepts_offers: $("#lmO", r).checked, meetup: $("#lmMt", r).checked, ships: $("#lmSh", r).checked, notes: $("#lmN", r).value.trim() || null });
        toast(row.moderation === "flagged" ? `Held for a look: ${row.mod_reason}` : "Listed on Market"); ctx.closeSheet();
      } catch (err) { toast(err.message); e.target.disabled = false; e.target.textContent = "List it"; }
    };
  });
}
