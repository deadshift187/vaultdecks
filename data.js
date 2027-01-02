// Plain http (phone over LAN/Tailscale) isn't a secure context, so Safari has no crypto.randomUUID.
// Get a photo's bytes even when iOS Safari has broken the stored Blob. null = unreadable.
const withTimeout = (pr, ms) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), ms))]);
export async function readPhoto(blob) {
  if (!blob) return null;
  if (blob instanceof ArrayBuffer) return blob.byteLength ? blob : null;
  if (blob.buf instanceof ArrayBuffer) return blob.buf.byteLength ? blob.buf : null;
  try { const b = await withTimeout(blob.arrayBuffer(), 15000); if (b.byteLength) return b; } catch {}
  try { const b = await withTimeout(new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsArrayBuffer(blob); }), 15000); if (b.byteLength) return b; } catch {}
  try {   // last try: draw it (the thumbnail may still show) and re-encode
    const url = URL.createObjectURL(blob);
    const img = await withTimeout(new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }), 15000);
    const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    const out = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.9));
    if (out) { const b = await out.arrayBuffer(); if (b.byteLength) return b; }
  } catch {}
  return null;
}
export const createSnap = { skipped: null };   // indexes of photos the last send had to leave behind

const newId = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
  : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
// Data layer. Two backends with the same methods:
//   supabase: the real multi-store backend (auth, RLS, storage, snap-read edge function)
//   demo:     runs entirely on the phone (IndexedDB + localStorage) with sample reads,
//             so the screens can be tried before any account exists. Nothing leaves the device.

import { cloudStage } from "./stage.js";
import { rtClient } from "./rt.js";
import { cloudMarket, demoMarket, lazyCloudMarket } from "./market.js";
export const CONSENT_VERSION = "2026-12-ai-v1";

export async function makeBackend(cfg) {
  if (cfg.LOCAL) return localBackend();
  return cfg.DEMO || !cfg.SUPABASE_ANON_KEY || cfg.SUPABASE_ANON_KEY.startsWith("PASTE") ? demoBackend() : supabaseBackend(cfg);
}

// Inside the iPhone app, our own pages (Terms, Privacy, Support) and email links must use the real web address, or iOS can't open them.
export const SITE = "https://vaultdeckstcg.com/app/", NATIVE = !!globalThis.window?.Capacitor?.isNativePlatform?.();
if (NATIVE) {
  const web = (u) => (u && !/^[a-z]+:/i.test(u) ? new URL(u, SITE).href : u), open0 = window.open.bind(window);
  window.open = (u, ...a) => open0(web(u), ...a);
  document.addEventListener("click", (e) => { const a = e.target.closest?.('a[target="_blank"]'); if (a) a.href = web(a.getAttribute("href")); }, true);
}

const PUBLIC_PRICES = false;   // PriceCharting prices stay off the public app until their commercial license is signed (see scripts/deploy-web.mjs)
async function todaysList() { const r = await fetch("https://deadshift187.github.io/vaultdecks/explore.json", { cache: "no-store" });   // refreshed there every day; the app itself can live on any address
      if (!r.ok) throw new Error("today's list isn't up yet"); return r.json(); }

// ====================================================================== supabase
// Photos first, then the snap and its photo list, so a dropped signal never leaves half a snap. Safe to call again with the same id.
export async function sendSnap(db, storeId, { id = newId(), mode, hint, category, source, cost, photos, meta }, pause = 700) {
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const have = must(await db.from("snaps").select("id, photos(storage_path)").eq("id", id).maybeSingle()), rows = [];
  for (const [n, p] of photos.entries()) {
    const path = `${storeId}/snaps/${id}/${n}-${p.kind}.jpg`; rows.push({ store_id: storeId, snap_id: id, kind: p.kind, storage_path: path });
    if (have?.photos?.some((x) => x.storage_path === path)) continue;
    const bytes = await readPhoto(p.blob); if (!bytes) throw new Error(`Photo ${n + 1} can't be read on this phone. Retake it`);
    let error; for (let t = 0; t < 3; t++) { ({ error } = await db.storage.from("photos").upload(path, bytes, { contentType: "image/jpeg" })); if (!error || /exists|duplicate/i.test(error.message)) { error = null; break; } if (t < 2) await new Promise((r) => setTimeout(r, pause * (t + 1))); }
    if (error) throw new Error(error.message);
  }
  // price check and grade hunt aren't inventory: the database stores them as scans, marked with what they really are
  const real = ["package", "scan", "item"].includes(mode);
  if (!have) must(await db.from("snaps").insert({ id, store_id: storeId, mode: real ? mode : "scan", hint: (hint || "").slice(0, 500) || null, category: category || null,
    source: source || null, cost: cost === "" || cost == null ? null : Number(cost), meta: real ? meta || {} : { ...meta, as_mode: mode } }));
  const left = rows.filter((r) => !have?.photos?.some((x) => x.storage_path === r.storage_path)); if (left.length) must(await db.from("photos").insert(left));
  return id;
}
export async function allRows(ask, page = 1000, most = 50000) {
  const out = [], seen = new Set(); for (let at = 0; at < most; at += page) { const { data, error } = await ask(at, at + page - 1); if (error) throw new Error(error.message); for (const r of data) if (!seen.has(r.id)) { seen.add(r.id); out.push(r); } if (data.length < page) break; } return out;
}
// The list is asked for every few seconds, so after the first full load only what changed comes down, plus a count.
// all() = every row, since(iso) = rows changed from then on, count() = how many there are now. A count that doesn't add up (something was deleted) or 10 minutes gone = everything again.
export function freshRows({ all, since, count }, every = 600000, now = Date.now) {
  let rows = null, fullAt = 0, last = 0, lastAt = 0; const ms = (r) => Date.parse(r.updated_at) || 0, copy = (x) => JSON.parse(JSON.stringify(x));   // callers change their rows; ours stay clean
  const top = () => { let m = 0; for (const r of rows.values()) m = Math.max(m, ms(r)); return m; };
  const whole = async () => { const at = now(), got = await all(); rows = new Map(got.map((r) => [r.id, copy(r)])); fullAt = at; return got; };
  return async () => {
    const newest = rows?.size ? top() : 0; if (!newest || now() - fullAt > every) return whole();
    if (newest !== last) { last = newest; lastAt = now(); }   // a slow save can carry an earlier time, so look back 20 s until it's been quiet for a minute. After that only newer ones, or a big import would come down again and again.
    const [diff, n] = await Promise.all([since(new Date(now() - lastAt > 60000 ? newest + 1 : newest - 20000).toISOString()), count()]);
    for (const r of diff) if (!rows.has(r.id) || ms(r) >= ms(rows.get(r.id))) rows.set(r.id, copy(r));
    if (n !== rows.size) return whole();
    return copy([...rows.values()].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : a.id < b.id ? -1 : 1)));
  };
}
// Snaps have no "last changed" time, but a finished one stays as it is. So: the open ones each time, the finished ones once.
// all() = the newest, open() = every one not finished, byId(ids), count() = how many there are. Anything that doesn't add up, or 10 minutes gone = all again.
export function freshSnaps({ all, open, byId, count }, most = 300, every = 600000, now = Date.now) {
  let known = null, total = 0, fullAt = 0; const copy = (x) => JSON.parse(JSON.stringify(x));
  const out = () => copy([...known.values()].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0)).slice(-most));
  const whole = async () => { const at = now(), [rows, n] = await Promise.all([all(), count()]); known = new Map(rows.map((r) => [r.id, r])); total = n; fullAt = at; return out(); };
  return async () => {
    if (!known?.size || now() - fullAt > every) return whole();
    const [live, n] = await Promise.all([open(), count()]), here = new Set(live.map((r) => r.id)), gone = [...known.values()].filter((r) => r.status !== "done" && !here.has(r.id)).map((r) => r.id), fresh = live.filter((r) => !known.has(r.id)).length;
    if (n !== total + fresh || gone.length > 50) return whole();
    const back = gone.length ? await byId(gone) : []; if (back.length !== gone.length) return whole();
    for (const r of [...live, ...back]) known.set(r.id, r); total = n; return out();
  };
}
async function supabaseBackend(cfg) {
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  const db = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const urls = {}, urlAt = {}, lists = {}, snapLists = {};
  // Store settings are for the owner and admins. A staff login gets no row back, which reads as gibberish: say it plainly.
  const boss = ({ data, error }) => { if (error && /coerce|multiple \(or no\) rows/i.test(error.message)) throw new Error("Only the owner or an admin can change that."); return must({ data, error }); };
  // One setting at a time, onto a fresh copy, so two devices (or two screens) never wipe each other's.
  const saveSetting = async (id, key, value) => { const cur = must(await db.from("stores").select("settings").eq("id", id).single()); return boss(await db.from("stores").update({ settings: { ...(cur.settings || {}), [key]: value } }).eq("id", id).select().single()); };
  const stage = cloudStage(db, { load: async (id) => must(await db.from("stores").select("s:settings->stream").eq("id", id).maybeSingle())?.s, // was = the copy this one was built on. false = someone saved in between, so nothing was written.
    save: async (id, v, was = null) => {
      const cur = must(await db.from("stores").select("settings").eq("id", id).single()).settings || {}; if ((cur.stream?.at ?? null) !== was) return false;
      const q = db.from("stores").update({ settings: { ...cur, stream: v } }).eq("id", id); if (must(await (was == null ? q.is("settings->stream->>at", null) : q.eq("settings->stream->>at", String(was))).select("id")).length) return true;
      if ((must(await db.from("stores").select("s:settings->stream").eq("id", id).maybeSingle())?.s?.at ?? null) === was) throw new Error("Not allowed to save for this store"); return false;
    } });
  // A function's own message ("You've used this month's scans") instead of "non-2xx status code".
  const fnError = async (error) => { let msg = error.message; try { msg = (await error.context.json()).error || msg; } catch { /* keep */ } return new Error(msg); };
  return {
    demo: false,
    market: cloudMarket(db),
    livePush: stage.push, overlayNewLink: stage.newLink, liveClear: () => stage.clear(localStorage.getItem("vi_store") || ""), stageLink: stage.link, ...stage.chase,
    // The library says SIGNED_IN again every time the app comes back to the front, so the caller gets the user too and can tell a real change.
    onAuth: (fn) => db.auth.onAuthStateChange((ev, ses) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") setTimeout(() => fn(ses?.user?.id || ""), 0); }),
    async session() { return (await db.auth.getSession()).data.session; },
    // Explore: today's list, published with the site each day from the PC's price lists (no AI, no cost).
    explore: PUBLIC_PRICES ? todaysList : undefined,
    async signInEmail(email) { const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: NATIVE ? SITE : location.href.split("#")[0] } }); if (error) throw error; },
    async signInPassword(email, password) { const { error } = await db.auth.signInWithPassword({ email, password }); if (error) throw new Error(/invalid/i.test(error.message) ? "That email and password don't match." : error.message); },
    async verifyCode(email, token) { const { error } = await db.auth.verifyOtp({ email, token, type: "email" }); if (error) throw new Error(/expired|invalid/i.test(error.message) ? "That code didn't work. Check it, or send a new one." : error.message); },
    async signInApple() { const { error } = await db.auth.signInWithOAuth({ provider: "apple", options: { redirectTo: location.href.split("#")[0] } }); if (error) throw error; },
    async signOut() { await db.auth.signOut(); },
    // Only your own seat: everyone on a team can see the whole roster, and without this a shared store shows up once per person.
    async stores() { const { data: { session } } = await db.auth.getSession(); return must(await db.from("members").select("role, stores(*)").eq("user_id", session?.user?.id)).map((m) => ({ ...m.stores, role: m.role })); },
    async createStore(name, mode = "reseller") { return must(await db.rpc("create_store", { p_name: name, p_mode: mode })); },
    // Joins any stores this verified email was invited to. Safe to call on every sign-in.
    async acceptInvites() { return must(await db.rpc("accept_invites")); },
    async invite(storeId, email, role = "staff") {
      const { data, error } = await db.functions.invoke("invite", { body: { store_id: storeId, email, role, redirect_to: location.href.split("#")[0] } });
      if (error || !data?.ok) throw new Error(data?.error || error?.message || "Invite failed"); return data;
    },
    async invites(storeId) { return must(await db.from("invites").select("*").eq("store_id", storeId).is("accepted_at", null).order("created_at")); },
    async cancelInvite(id) { if (!must(await db.from("invites").delete().eq("id", id).select("id")).length) throw new Error("Only the owner or an admin can do that"); },
    // Who can open this store. Emails come from the invites they accepted (owner and admins see those).
    async team(storeId) {
      const [people, inv, { data: { session } }] = await Promise.all([db.from("members").select("user_id, role").eq("store_id", storeId), db.from("invites").select("id, email, role, accepted_by, accepted_at, expires_at").eq("store_id", storeId).order("created_at"), db.auth.getSession()]);
      const list = must(inv), me = session?.user?.id;
      return { people: must(people).map((m) => ({ ...m, me: m.user_id === me, email: m.user_id === me ? session.user.email : list.findLast((i) => i.accepted_by === m.user_id)?.email || null })), waiting: list.filter((i) => !i.accepted_at).map((i) => ({ ...i, late: Date.parse(i.expires_at) < Date.now() })) };
    },
    async removeMember(storeId, userId) { if (!must(await db.from("members").delete().eq("store_id", storeId).eq("user_id", userId).select("user_id")).length) throw new Error("Only the owner or an admin can do that"); },
    async updateStore(id, patch) { return boss(await db.from("stores").update(patch).eq("id", id).select().single()); },
    saveSetting,
    async hasConsent() { return must(await db.from("ai_consents").select("version").eq("version", CONSENT_VERSION)).length > 0; },
    async giveConsent() { must(await db.from("ai_consents").upsert({ version: CONSENT_VERSION }, { onConflict: "user_id,version", ignoreDuplicates: true })); },

    async snaps(storeId) {
      // newest 300, shown oldest first (a store with more used to lose its newest snaps)
      const from = () => db.from("snaps").select("*, photos(kind, storage_path)").eq("store_id", storeId), top = async (q) => must(await q.order("created_at", { ascending: false }).limit(300));
      snapLists[storeId] ||= freshSnaps({ all: () => top(from()), open: () => top(from().neq("status", "done")), byId: (ids) => top(from().in("id", ids)),
        count: async () => { const { count, error } = await db.from("snaps").select("id", { count: "exact", head: true }).eq("store_id", storeId); if (error || count == null) throw new Error(error?.message || "Failed to fetch"); return count; } });
      return (await snapLists[storeId]()).map((s) => (s.meta?.as_mode ? { ...s, mode: s.meta.as_mode } : s));
    },
    outbox: true,   // snaps wait on the phone until they're really sent (outbox.js)
    createSnap: (storeId, job) => sendSnap(db, storeId, job),
    async readSnap(id) { const { error } = await db.functions.invoke("snap-read", { body: { snap_id: id } }); if (error) throw await fnError(error); },
    async deleteSnap(snap) {
      if (snap.photos?.length) must(await db.storage.from("photos").remove(snap.photos.map((p) => p.storage_path)));
      if (!must(await db.from("snaps").delete().eq("id", snap.id).select("id")).length && must(await db.from("snaps").select("id").eq("id", snap.id).maybeSingle())) throw new Error("Only the owner or an admin can delete a snap.");
    },
    async acceptSnap(id, picks) { return must(await db.rpc("accept_snap", { p_snap: id, p_picks: picks })); },
    async closeSnap(id) { must(await db.from("snaps").update({ status: "done" }).eq("id", id).select("id")); },   // a price check you're done with
    async rejectSnap(id, note) { must(await db.rpc("reject_snap", { p_snap: id, p_note: note })); },
    async photoUrls(paths) {
      // Links last an hour; renew at 50 minutes so pictures don't break halfway through a show.
      const old = Date.now() - 50 * 60000, need = [...new Set(paths.filter((p) => p && !(urls[p] && urlAt[p] > old)))];
      for (let i = 0; i < need.length; i += 500) for (const r of must(await db.storage.from("photos").createSignedUrls(need.slice(i, i + 500), 3600))) if (r.signedUrl) { urls[r.path] = r.signedUrl; urlAt[r.path] = Date.now(); }
      return urls;
    },

    // The server hands out 1,000 rows at most per ask, so keep asking until they're all here.
    items(storeId) {
      const from = () => db.from("item_profit").select("*").eq("store_id", storeId), sorted = (q) => allRows((a, b) => q().order("created_at", { ascending: false }).order("id").range(a, b));
      return (lists[storeId] ||= freshRows({ all: () => sorted(from), since: (t) => sorted(() => from().gte("updated_at", t)),
        count: async () => { const { count, error } = await db.from("items").select("id", { count: "exact", head: true }).eq("store_id", storeId); if (error || count == null) throw new Error(error?.message || "Failed to fetch"); return count; } }))();
    },
    async updateItem(id, patch) { return must(await db.from("items").update(patch).eq("id", id).select().single()); },
    async addItems(storeId, rows, onStep = () => {}) { let n = 0; for (let k = 0; k < rows.length; k += 100) { const part = rows.slice(k, k + 100); must(await db.from("items").insert(part.map((r) => ({ ...r, store_id: storeId }))).select("id")); n += part.length; onStep(n); } return n; },
    // Only if nobody sold it meanwhile (prev = our own earlier price, which this one replaces). false = left alone.
    async sellIfOpen(id, { price, on, fees, ship, show, buyer, at }, prev = []) {
      const q = db.from("items").update({ status: "sold", sold_price: price, sold_on: on, sold_at: at || new Date().toISOString(), ...(fees != null ? { fees } : {}), ...(ship != null ? { ship_cost: ship } : {}) }).eq("id", id);
      if (!must(await (prev?.length ? q.eq("status", "sold").in("sold_price", prev) : q.not("status", "in", "(sold,merged)")).select("id")).length) return false;
      if (show) must(await db.from("show_items").update({ sold_price: price, buyer: buyer ?? null }).eq("show_id", show).eq("item_id", id)); return true;
    },
    // Takes back our own sale only: a different price means someone else sold it since.
    async unsell(id, prices, show) {
      if (show) must(await db.from("show_items").update({ sold_price: null, buyer: null }).eq("show_id", show).eq("item_id", id).in("sold_price", prices));
      return must(await db.from("items").update({ status: "in_hand", sold_price: null, sold_on: null, sold_at: null, fees: null, ship_cost: null }).eq("id", id).eq("status", "sold").in("sold_price", prices).select("id")).length > 0;
    },
    async sellItem(id, { price, on, fees, ship, show, buyer }) {
      return must(await db.rpc("sell_item", { p_item: id, p_price: price, p_on: on, p_fees: fees ?? null, p_ship: ship ?? null, p_show: show ?? null, p_buyer: buyer ?? null }));
    },

    async shows(storeId) { return must(await db.from("shows").select("*, show_items(item_id, position, start_bid, sold_price, buyer, units, tier)").eq("store_id", storeId).order("created_at", { ascending: false })); },
    async createShow(storeId, show) { return must(await db.from("shows").insert({ ...show, store_id: storeId }).select().single()); },
    async updateShow(id, patch) { return must(await db.from("shows").update(patch).eq("id", id).select().single()); },
    async deleteShow(id) { must(await db.from("shows").delete().eq("id", id)); },
    async addToShow(storeId, showId, itemIds, start) {
      must(await db.from("show_items").upsert(itemIds.map((item_id, i) => ({ show_id: showId, item_id, store_id: storeId, position: start + i }))));
    },
    async updateShowItem(showId, itemId, patch) { must(await db.from("show_items").update(patch).eq("show_id", showId).eq("item_id", itemId)); },
    async removeFromShow(showId, itemId) { must(await db.from("show_items").delete().eq("show_id", showId).eq("item_id", itemId)); },

    async deleteAccount() { const { error } = await db.functions.invoke("delete-account", { body: { confirm: true } }); if (error) throw await fnError(error); await db.auth.signOut(); },
    // Cloud versions of the PC-only features (supabase/functions/vault-api).
    ...Object.fromEntries(["priceReview", "confirmPrice", "fixPrice", "unlockPrice", "priceCandidates", "pickMatch", "refreshPrices", "certLookup", "customOrder", "customOrders", "gradePrices", "coinSpecs", "coinCheck", "cardCandidates", "pickCard"]
      .map((m) => [m, async (...a) => {
        const { data, error } = await db.functions.invoke("vault-api", { body: { m, a } });
        if (error) throw await fnError(error);
        return data?.data ?? null;
      }])),
    async scansLeft(storeId) { return must(await db.rpc("scans_left", { p_store: storeId })); },
  };
}

// ====================================================================== local
// The real app running against server.mjs on Saint's PC: data on disk, photos read by Claude with the store's own key.
function localBackend() {
  const call = async (m, ...a) => {
    const r = await fetch("/api/rpc", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ m, a }) });
    const j = await r.json().catch(() => ({ error: "Server not reachable" }));
    if (j.error) throw new Error(j.error); return j.data;
  };
  const rpc = (m) => (...a) => call(m, ...a);
  return {
    demo: false, local: true,
    market: lazyCloudMarket(window.VI_CONFIG),
    onAuth: () => {},
    async session() { return { user: { id: "owner", email: "Vault Decks" } }; },
    async signInEmail() {}, async signInApple() {}, async signOut() {},
    gradePicks: rpc("gradePicks"),
    stores: rpc("stores"), createStore: rpc("stores"), updateStore: rpc("updateStore"),
    hasConsent: rpc("hasConsent"), giveConsent: rpc("giveConsent"), status: rpc("status"), syncLive: rpc("syncLive"), costs: rpc("costs"), closeSnap: rpc("closeSnap"),
    snaps: rpc("snaps"),
    setKeys: rpc("setKeys"), priceReview: rpc("priceReview"), confirmPrice: rpc("confirmPrice"), fixPrice: rpc("fixPrice"), unlockPrice: rpc("unlockPrice"), recheckPrices: rpc("recheckPrices"), refreshPrices: rpc("refreshPrices"), priceCandidates: rpc("priceCandidates"), pickMatch: rpc("pickMatch"), gradePrices: rpc("gradePrices"), coinSpecs: rpc("coinSpecs"), coinCheck: rpc("coinCheck"), cardCandidates: rpc("cardCandidates"), pickCard: rpc("pickCard"), checkKeys: rpc("checkKeys"), mailProviders: rpc("mailProviders"), mailConnect: rpc("mailConnect"), mailRemove: rpc("mailRemove"), mailScan: rpc("mailScan"), tracker: rpc("tracker"),
    async createSnap(storeId, { mode, hint, category, source, cost, photos, meta }) {
      createSnap.skipped = null;
      const id = newId(); const ph = []; const skipped = [];
      for (const [n, p] of photos.entries()) {
        const path = `snaps/${new Date().toISOString().slice(0, 10)}/${id}/${n}-${p.kind}.jpg`;
        // iOS Safari can lose the bytes of a Blob kept in IndexedDB (upload sends 0 bytes, "Load failed"). readPhoto tries
        // every way to get them back (direct, FileReader, redraw from the thumbnail). One it truly can't read is skipped and
        // stays in the draft; the rest still go.
        const bytes = await readPhoto(p.blob);
        if (!bytes) { skipped.push(n); continue; }
        let r, last;
        for (let tryN = 0; tryN < 3 && !r; tryN++) {   // a dropped photo gets 2 more tries before the snap stops
          r = await fetch("/api/photo/" + path, { method: "PUT", body: bytes, headers: { "Content-Type": "image/jpeg" }, signal: AbortSignal.timeout(90000) }).catch((e) => { last = e; return null; });
        }
        if (!r) throw new Error(last?.name === "TimeoutError" ? `Photo ${n + 1} of ${photos.length} upload timed out, check the connection to the PC` : `Can't reach the PC on photo ${n + 1} of ${photos.length} (${last?.message})`);
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || `Photo ${n + 1} didn't upload (${r.status})`);
        ph.push({ kind: p.kind, storage_path: path });
      }
      if (!ph.length) throw new Error(`none of the ${photos.length} photos can be read on this phone`);
      const snapId = await call("createSnap", storeId, { mode, hint, category, source, cost, photos: ph, meta });
      if (skipped.length) createSnap.skipped = skipped;
      return snapId;
    },
    readSnap: rpc("readSnap"), deleteSnap: rpc("deleteSnap"), acceptSnap: rpc("acceptSnap"), rejectSnap: rpc("rejectSnap"),
    async photoUrls(paths) { const u = {}; for (const p of paths) if (p) u[p] = "/api/photo/" + p; return u; },
    items: rpc("items"), orders: rpc("orders"), updateItem: rpc("updateItem"), sellItem: rpc("sellItem"),
    shows: rpc("shows"), createShow: rpc("createShow"), updateShow: rpc("updateShow"), deleteShow: rpc("deleteShow"),
    addToShow: rpc("addToShow"), updateShowItem: rpc("updateShowItem"), removeFromShow: rpc("removeFromShow"),
    usage: rpc("usage"),
    certLookup: rpc("certLookup"), customOrder: rpc("customOrder"), customOrders: rpc("customOrders"), updateCustomOrder: rpc("updateCustomOrder"), livePush: rpc("livePush"), chaseGet: rpc("chaseGet"), chaseSave: rpc("chaseSave"), chaseHit: rpc("chaseHit"), chaseSpot: rpc("chaseSpot"), fillImages: rpc("fillImages"), obsStatus: rpc("obsStatus"), obsSetup: rpc("obsSetup"), obsCams: rpc("obsCams"), explore: rpc("explore"), exploreSearch: rpc("exploreSearch"), movers: rpc("movers"), pullAdd: rpc("pullAdd"), pullsGet: rpc("pullsGet"), pullsClear: rpc("pullsClear"), findSets: rpc("findSets"), tickerOn: rpc("tickerOn"), tickerOff: rpc("tickerOff"), tickerGet: rpc("tickerGet"), obsZoom: rpc("obsZoom"), liveClear: rpc("liveClear"),
    async deleteAccount() { throw new Error("Not available on the local server"); },
  };
}

// ====================================================================== demo
function demoBackend() {
  const stage = cloudStage(rtClient((window.VI_CONFIG?.SUPABASE_URL || ""), window.VI_CONFIG?.SUPABASE_ANON_KEY || ""));   // the sample store can try the stream overlay too: nothing is stored
  const K = "vip_demo_v1";
  const load = () => JSON.parse(localStorage.getItem(K) || "null") || { stores: [], snaps: [], items: [], shows: [], consent: false, user: null, sku: 1 };
  let st = load();
  const save = () => localStorage.setItem(K, JSON.stringify(st));
  const uid = () => newId();
  const now = () => new Date().toISOString();
  let authCb = () => {};

  // photo blobs live in IndexedDB (localStorage is too small for photos)
  const idb = new Promise((res, rej) => { const r = indexedDB.open("vip_demo_photos", 1); r.onupgradeneeded = () => r.result.createObjectStore("p"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const put = async (k, v) => { const d = await idb; return new Promise((res, rej) => { const t = d.transaction("p", "readwrite"); t.objectStore("p").put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); };
  const get = async (k) => { const d = await idb; return new Promise((res) => { const q = d.transaction("p").objectStore("p").get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); };
  const del = async (k) => { const d = await idb; d.transaction("p", "readwrite").objectStore("p").delete(k); };
  const urls = {};
  const sku = (store) => `${store.sku_prefix || "VI"}-${String(st.sku++).padStart(4, "0")}`;
  const profit = (i) => ({
    ...i,
    cost_total: (i.cost || 0) * Math.max(i.qty || 1, 1),
    profit: i.sold_price != null ? i.sold_price - (i.fees || 0) - (i.ship_cost || 0) - (i.cost || 0) * Math.max(i.qty || 1, 1) : null,
    upside: i.market != null ? (i.market - (i.cost || 0)) * Math.max(i.qty || 1, 1) : null,
  });

  function seed(storeId) {
    // one in-transit order so the order match can be tried
    const store = st.stores.find((s) => s.id === storeId);
    const mk = (o) => ({ id: uid(), store_id: storeId, sku: sku(store), qty: 1, attributes: {}, created_at: now(), ...o });
    const pic = (n) => `sample/${n}.svg`;   // drawn for the app (scripts/make-sample-art.py): no real cards or brands
    st.items.push(
      mk({ type: "slab", category: "tcg", title: "Stormwing Holo", brand: "Sky Realm", year: "1999", set_name: "Sky Realm", card_number: "4/102", grader: "PSA", grade: "9", cert: "48213377", cost: 410, status: "in_transit", source: "whatnot", order_no: "WN-58123", order_platform: "whatnot", market: 520, market_src: "Demo comps", photo_path: pic("stormwing") }),
      mk({ type: "slab", category: "tcg", title: "Frost Otter Holo", brand: "Sky Realm", year: "1999", set_name: "Sky Realm", card_number: "11/102", grader: "PSA", grade: "10", cert: "48213402", cost: 285, status: "in_hand", market: 430, market_src: "Demo comps", location: "Slab box 1", received_at: "2026-12-12", photo_path: pic("frost-otter") }),
      mk({ type: "slab", category: "sports_cards", title: "Jay Rivers Rookie", brand: "Courtside", year: "2023", set_name: "Courtside", card_number: "7", grader: "PSA", grade: "10", cert: "81122934", cost: 160, status: "in_hand", market: 245, market_src: "Demo comps", location: "Slab box 1", received_at: "2026-12-09", photo_path: pic("rookie") }),
      mk({ type: "slab", category: "comics", title: "Night Courier #1", brand: "Lantern Comics", year: "1988", grader: "CGC", grade: "9.4", cert: "3891224006", cost: 610, status: "in_hand", market: 740, market_src: "Demo comps", location: "Box A", received_at: "2026-11-20", photo_path: pic("night-courier") }),
      mk({ type: "slab", category: "coins", title: "1921 Silver Dollar", year: "1921", grader: "PCGS", grade: "MS64", cert: "41887210", cost: 70, status: "in_hand", market: 92, market_src: "Demo comps", location: "Coin tray", received_at: "2026-12-02", photo_path: pic("silver-dollar") }),
      mk({ type: "sealed", category: "tcg", title: "Sky Realm Booster Box", brand: "Sky Realm", cost: 365, status: "in_hand", market: 455, market_src: "Demo comps", location: "Hold box", received_at: "2026-12-01", photo_path: pic("booster-box") }),
      mk({ type: "slab", category: "tcg", title: "Lantern Hare Holo", brand: "Sky Realm", year: "2001", set_name: "Sky Realm", card_number: "27/110", grader: "CGC", grade: "8", cert: "4019937006", cost: 38, status: "in_hand", market: 64, market_src: "Demo comps", location: "Slab box 1", received_at: "2026-11-24", photo_path: pic("lantern-hare") }),
      mk({ type: "apparel", category: "apparel", title: "Desert Riders Tour Tee", brand: "Vintage", year: "1991", size: "XL", condition: "Light fading, single stitch", cost: 18, status: "listed", list_price: 95, listed_on: "ebay", market: 85, market_src: "Demo comps", received_at: "2026-11-28", photo_path: pic("vintage-tee") }),
      mk({ type: "cib", category: "video_games", title: "Pixel Quest (Handheld)", condition: "CIB, box crease", cost: 45, status: "sold", sold_price: 120, sold_on: "whatnot", sold_at: new Date(Date.now() - 3 * 864e5).toISOString(), fees: 12, market: 110, market_src: "Demo comps", received_at: "2026-11-15", photo_path: pic("pixel-quest") }),
    );
    store.ship_names = [{ name: "Vintage Vault Supply", platform: "whatnot" }];
  }

  const SAMPLES = {
    tcg: { category: "tcg", kind: "slab", title: "Stormwing Holo", brand: "Sky Realm", year: "1999", set_name: "Sky Realm", number: "4/102", variant: "Unlimited", language: "English", grader: "PSA", grade: "9", cert: "48213377", condition: null, size: null, upc: null, attributes: [], search_query: "Stormwing Sky Realm Holo 4/102 PSA 9", confidence: 93, notes: null,
           pop: { total: 21843, higher: 4120, source: "PSA" }, cert_check: { ok: true, source: "PSA", detail: "1999 Sky Realm Stormwing-Holo #4 MINT 9" },
           comps: { market: 520, low: null, high: null, count: null, window: null, source: "PriceCharting", grade_label: "PSA 9", live: { from: 539, count: 41, source: "eBay live listings" } } },
    sports_cards: { category: "sports_cards", kind: "slab", title: "Jay Rivers Rookie", brand: "Courtside", year: "2023", set_name: "Courtside", number: "7", variant: "Silver", language: null, grader: "PSA", grade: "10", cert: "81122934", condition: null, size: null, upc: null, attributes: [], search_query: "2023 Courtside Jay Rivers 7 PSA 10", confidence: 90, notes: null,
           pop: { total: 3120, higher: 0, source: "PSA" }, cert_check: { ok: true, source: "PSA", detail: "2023 Courtside Jay Rivers #7 Silver GEM MT 10" },
           comps: { market: 1150, low: null, high: null, count: null, window: null, source: "PriceCharting", grade_label: "PSA 10", live: { from: 1199, count: 64, source: "eBay live listings" } } },
    comics: { category: "comics", kind: "slab", title: "Night Courier #1", brand: "Lantern Comics", year: "1988", set_name: "Night Courier", number: "1", variant: "Direct Edition", language: "English", grader: "CGC", grade: "9.4", cert: "3891224006", condition: "White pages", size: null, upc: null, attributes: [{ name: "Key", value: "First issue" }], search_query: "Night Courier 1 CGC 9.4 white pages", confidence: 91, notes: "CGC cert not auto-verified (no CGC API).",
           pop: null, cert_check: null,
           comps: { market: 740, low: null, high: null, count: null, window: null, source: "PriceCharting", grade_label: "9.4", live: { from: 775, count: 22, source: "eBay live listings" } } },
    coins: { category: "coins", kind: "slab", title: "1921 Morgan Silver Dollar", brand: "US Mint", year: "1921", set_name: "Morgan Dollar", number: null, variant: "P (no mint mark)", language: null, grader: "PCGS", grade: "MS64", cert: "41887210", condition: null, size: null, upc: null, attributes: [{ name: "Mint mark", value: "none (Philadelphia)" }], search_query: "1921 Morgan Dollar PCGS MS64", confidence: 88, notes: null,
           pop: null, cert_check: null,
           comps: { market: 92, low: 80, high: 105, count: 30, window: "30 days", source: "Demo comps", grade_label: "MS64", live: { from: 95, count: 120, source: "eBay live listings" } } },
    video_games: { category: "video_games", kind: "cib", title: "Pokémon Yellow", brand: "Nintendo", year: "1999", set_name: "Game Boy", number: "DMG-APSE-USA", variant: null, language: "English", grader: null, grade: null, cert: null, condition: "Complete in box, light box wear", size: null, upc: "045496730994", attributes: [], search_query: "Pokemon Yellow Game Boy complete in box", confidence: 86, notes: null,
           pop: null, cert_check: null,
           comps: { market: 110, low: null, high: null, count: null, window: null, source: "PriceCharting", grade_label: "CIB", live: { from: 119, count: 77, source: "eBay live listings" } } },
    apparel: { category: "apparel", kind: "apparel", title: "Vintage Harley-Davidson 3D Emblem Tee", brand: "Harley-Davidson", year: "1990s", set_name: null, number: null, variant: "Single stitch", language: null, grader: null, grade: null, cert: null, condition: "Light fading, no holes", size: "XL", upc: null, attributes: [{ name: "Tag", value: "Hanes Beefy-T, Made in USA" }, { name: "Stitch", value: "single stitch" }], search_query: "vintage 90s Harley Davidson 3D emblem single stitch tee XL", confidence: 80, notes: "Era from tag and stitching; check pit-to-pit.",
           pop: null, cert_check: null,
           comps: { market: 85, low: 60, high: 120, count: null, window: null, source: "eBay live listings only", grade_label: null, live: { from: 79, count: 18, source: "eBay live listings" } } },
    sneakers: { category: "sneakers", kind: "footwear", title: "Nike Air Jordan 1 Retro High OG Chicago Lost & Found", brand: "Nike", year: "2022", set_name: "Air Jordan 1", number: "DZ5485-612", variant: null, language: null, grader: null, grade: null, cert: null, condition: "New, box included", size: "10", upc: null, attributes: [], search_query: "Jordan 1 Lost and Found DZ5485-612 size 10", confidence: 89, notes: null,
           pop: null, cert_check: null,
           comps: { market: 255, low: 230, high: 290, count: null, window: null, source: "eBay live listings only", grade_label: null, live: { from: 249, count: 210, source: "eBay live listings" } } },
    funko: { category: "funko", kind: "sealed", title: "Funko Pop! Freddy Funko as Venom (SDCC)", brand: "Funko", year: "2019", set_name: "Freddy Funko", number: "SE", variant: "LE 400", language: null, grader: null, grade: null, cert: null, condition: "Box minor wear", size: null, upc: null, attributes: [], search_query: "Freddy Funko Venom SDCC 2019 LE 400", confidence: 78, notes: null,
           pop: null, cert_check: null,
           comps: { market: 610, low: null, high: null, count: null, window: null, source: "PriceCharting", grade_label: null, live: { from: 650, count: 4, source: "eBay live listings" } } },
  };

  function fakeRead(snap) {
    const pick = SAMPLES[snap.category] || SAMPLES.tcg;
    const items = [JSON.parse(JSON.stringify(pick))];
    if (snap.mode === "package" && (snap.category === "tcg" || !snap.category) && Math.random() < 0.5) {
      items.push({ ...JSON.parse(JSON.stringify(SAMPLES.tcg)), title: "Frost Otter Holo", number: "11/102", cert: "48213378", grade: "9", search_query: "Frost Otter Sky Realm Holo PSA 9",
        pop: { total: 6210, higher: 412, source: "PSA" }, cert_check: { ok: true, source: "PSA", detail: "1999 Sky Realm Frost Otter-Holo #11 MINT 9" },
        comps: { market: 610, low: null, high: null, count: null, window: null, source: "PriceCharting", grade_label: "PSA 9", live: { from: 649, count: 30, source: "eBay live listings" } } });
    }
    const label = snap.mode === "package"
      ? { visible: true, recipient_name: "Vintage Vault Supply", sender: "cardking88", carrier: "USPS", tracking: "9400 1112 0254 7781 5530 12", order_no: null }
      : { visible: false, recipient_name: null, sender: null, carrier: null, tracking: null, order_no: null };
    return { label, items };
  }
  function match(storeId, read) {
    const open = st.items.filter((i) => i.store_id === storeId && i.status === "in_transit");
    const taken = new Set();
    return read.items.map((r) => {
      const cands = open.map((it) => {
        let score = 0; const why = [];
        if (r.cert && it.cert && r.cert === it.cert) { score += 90; why.push("cert matches"); }
        if (r.title && it.title && r.title.toLowerCase() === it.title.toLowerCase()) { score += 30; why.push("name matches"); }
        if (r.grade && it.grade === r.grade) { score += 10; why.push("grade matches"); }
        if (read.label?.recipient_name === "Vintage Vault Supply" && it.order_platform === "whatnot") { score += 10; why.push("label says whatnot"); }
        return { item_id: it.id, sku: it.sku, title: it.title, score: Math.min(score, 100), why, cost: it.cost, order_no: it.order_no, platform: it.order_platform };
      }).filter((c) => c.score >= 25).sort((a, b) => b.score - a.score);
      const best = cands.find((c) => !taken.has(c.item_id) && c.score >= 50) || null;
      if (best) taken.add(best.item_id);
      return { best, candidates: cands.slice(0, 3) };
    });
  }

  return {
    explore: PUBLIC_PRICES ? todaysList : undefined,
    demo: true,
    livePush: stage.push, overlayNewLink: stage.newLink, liveClear: () => stage.clear(localStorage.getItem("vi_store") || ""), stageLink: stage.link, ...stage.chase,
    market: demoMarket(),
    onAuth: (fn) => { authCb = fn; },
    async session() { return st.user ? { user: st.user } : null; },
    async signInEmail(email) { st.user = { id: uid(), email }; save(); setTimeout(authCb, 50); },
    async verifyCode(email) { st.user = { id: uid(), email }; save(); setTimeout(authCb, 50); },
    async signInApple() { st.user = { id: uid(), email: "apple-user@demo" }; save(); setTimeout(authCb, 50); },
    async signOut() { st.user = null; save(); setTimeout(authCb, 50); },
    async stores() { return st.stores.map((s) => ({ ...s, role: "owner" })); },
    async createStore(name, mode = "reseller") { const s = { id: uid(), name, mode, plan: "trial", sku_prefix: "VI", ship_names: [], settings: {}, created_at: now() }; st.stores.push(s); seed(s.id); save(); return s; },
    async saveSetting(id, key, value) { const s = st.stores.find((x) => x.id === id); s.settings = { ...(s.settings || {}), [key]: value }; save(); return s; },
    async updateStore(id, patch) { const s = st.stores.find((x) => x.id === id); Object.assign(s, patch); save(); return s; },
    async hasConsent() { return !!st.consent; },
    async giveConsent() { st.consent = now(); save(); },

    async snaps(storeId) { return st.snaps.filter((s) => s.store_id === storeId); },
    outbox: true,
    async createSnap(storeId, { id = uid(), mode, hint, category, source, cost, photos, meta }) {
      if (navigator.onLine === false) throw new Error("Failed to fetch"); if (st.snaps.some((x) => x.id === id)) return id;
      const ph = [];
      for (const [n, p] of photos.entries()) { const path = `${storeId}/snaps/${id}/${n}-${p.kind}.jpg`; await put(path, p.blob); ph.push({ kind: p.kind, storage_path: path }); }
      st.snaps.push({ id, store_id: storeId, mode, hint, category, source, cost: cost === "" || cost == null ? null : Number(cost), meta: meta || {}, status: "pending", photos: ph, history: [], created_at: now() });
      save(); return id;
    },
    async readSnap(id) {
      const s = st.snaps.find((x) => x.id === id); if (!s) return;
      s.status = "reading"; save();
      await new Promise((r) => setTimeout(r, 1600 + Math.random() * 1200));
      const t = st.snaps.find((x) => x.id === id); if (!t) return;
      t.read = fakeRead(t); t.matches = match(t.store_id, t.read); t.status = "review"; t.model = "demo"; t.cost_usd = 0; save();
    },
    async deleteSnap(snap) { for (const p of snap.photos || []) await del(p.storage_path); st.snaps = st.snaps.filter((x) => x.id !== snap.id); save(); },
    async acceptSnap(id, picks) {
      const s = st.snaps.find((x) => x.id === id); const store = st.stores.find((x) => x.id === s.store_id); const ids = [];
      const cover = s.photos.find((p) => p.kind !== "label")?.storage_path || s.photos[0]?.storage_path;
      for (const p of picks) {
        if (p.skip) continue; const r = s.read.items[p.index];
        if (p.match_item_id) {
          const it = st.items.find((i) => i.id === p.match_item_id);
          Object.assign(it, { status: it.status === "in_transit" ? "in_hand" : it.status, received_at: it.received_at || now().slice(0, 10), pop: r.pop || it.pop, comps: r.comps || it.comps, market: r.comps?.market ?? it.market, market_src: r.comps?.source ?? it.market_src, photo_path: it.photo_path || cover, location: p.location || it.location, cost: it.cost ?? (p.cost ? Number(p.cost) : null), msrp: it.msrp ?? (r.msrp === "" || r.msrp == null || isNaN(+r.msrp) ? null : +r.msrp) });
          ids.push(it.id);
        } else {
          const it = { id: uid(), store_id: s.store_id, sku: sku(store), type: r.kind, category: r.category, title: p.title || r.title, brand: r.brand, year: r.year, set_name: r.set_name, card_number: r.number, variant: r.variant, language: r.language, grader: r.grader, grade: p.grade || r.grade, cert: r.cert, condition: r.condition, size: r.size, upc: r.upc,
            attributes: Object.fromEntries((r.attributes || []).map((a) => [a.name, a.value])), pop: r.pop, comps: r.comps, market: r.comps?.market ?? null, market_src: r.comps?.source ?? null,
            qty: Math.max(1, +p.qty || 1), cost: p.cost ? Number(p.cost) : s.cost, msrp: r.msrp === "" || r.msrp == null || isNaN(+r.msrp) ? null : +r.msrp, source: s.source, location: p.location || null, photo_path: cover, status: "in_hand", received_at: now().slice(0, 10), created_at: now() };
          st.items.unshift(it); ids.push(it.id);
        }
      }
      s.status = "done"; s.item_ids = ids; s.done_at = now(); save(); return ids;
    },
    async closeSnap(id) { const s = st.snaps.find((x) => x.id === id); if (s) { s.status = "done"; save(); } },
    async rejectSnap(id, note) { const s = st.snaps.find((x) => x.id === id); s.history.push({ ...s.read, rejected: note }); s.hint = [s.hint, note && "NOT: " + note].filter(Boolean).join(" | "); s.read = null; s.matches = null; s.status = "pending"; save(); },
    async photoUrls(paths) { for (const p of paths) if (p?.startsWith("sample/")) urls[p] = p; else if (p && !urls[p]) { const b = await get(p); if (b) urls[p] = URL.createObjectURL(b); } return urls; },

    async items(storeId) { return st.items.filter((i) => i.store_id === storeId).map(profit); },
    async updateItem(id, patch) { const it = st.items.find((i) => i.id === id); Object.assign(it, patch); save(); return it; },
    async addItems(storeId, rows, onStep = () => {}) { const store = st.stores.find((x) => x.id === storeId); for (const r of rows) st.items.push({ ...r, id: uid(), store_id: storeId, sku: sku(store), created_at: now() }); save(); onStep(rows.length); return rows.length; },
    // Demo: a sample coin ladder (shape of a real 1921 Morgan row) so the coin "Price by grade" panel can be tried.
    async gradePrices(id) {
      const it = st.items.find((i) => i.id === id); if (it?.category !== "coins") return { grades: [] };
      const L = [["Ungraded", "raw", 44.5], ["VF 20-35", "VF", 36.48], ["XF 40-45", "XF", 45], ["AU 50-58", "AU", 50.25], ["MS60", "MS60", 54], ["MS61", "MS61", 68.1],
        ["MS62", "MS62", 74.99], ["MS63", "MS63", 80], ["MS64", "MS64", 91.07], ["MS65", "MS65", 140.61], ["MS66", "MS66", 283.71]];
      return { product: "Demo prices · Morgan Dollar", grades: L.map(([label, grade, price]) => ({ label, grader: null, grade, price })) };
    },
    async sellIfOpen(id, s, prev = []) { const it = st.items.find((i) => i.id === id); if (!it || (it.status === "sold" ? !(prev || []).map(Number).includes(Number(it.sold_price)) : it.status === "merged")) return false; await this.sellItem(id, s); if (s.at) it.sold_at = s.at; save(); return true; },
    async unsell(id, prices, show) { const it = st.items.find((i) => i.id === id), p = prices.map(Number), si = st.shows.find((x) => x.id === show)?.show_items.find((x) => x.item_id === id); if (si && si.sold_price != null && p.includes(Number(si.sold_price))) Object.assign(si, { sold_price: null, buyer: null }); if (it?.status !== "sold" || !p.includes(Number(it.sold_price))) { save(); return false; } Object.assign(it, { status: "in_hand", sold_price: null, sold_on: null, sold_at: null, fees: null, ship_cost: null }); save(); return true; },
    async sellItem(id, { price, on, fees, ship, show, buyer }) {
      const it = st.items.find((i) => i.id === id); Object.assign(it, { status: "sold", sold_price: price, sold_on: on, sold_at: now(), fees: fees ?? it.fees, ship_cost: ship ?? it.ship_cost });
      if (show) { const sh = st.shows.find((x) => x.id === show); const si = sh?.show_items.find((x) => x.item_id === id); if (si) Object.assign(si, { sold_price: price, buyer }); }
      save(); return it;
    },

    async shows(storeId) { return st.shows.filter((s) => s.store_id === storeId); },
    async createShow(storeId, show) { const s = { id: uid(), store_id: storeId, status: "planning", format: "auction", platform: "whatnot", show_items: [], created_at: now(), ...show }; st.shows.unshift(s); save(); return s; },
    async updateShow(id, patch) { const s = st.shows.find((x) => x.id === id); Object.assign(s, patch); save(); return s; },
    async deleteShow(id) { st.shows = st.shows.filter((x) => x.id !== id); save(); },
    async addToShow(storeId, showId, itemIds, start) { const s = st.shows.find((x) => x.id === showId); itemIds.forEach((item_id, i) => { if (!s.show_items.some((x) => x.item_id === item_id)) s.show_items.push({ item_id, position: start + i, start_bid: null, sold_price: null, buyer: null }); }); save(); },
    async updateShowItem(showId, itemId, patch) { const si = st.shows.find((x) => x.id === showId).show_items.find((x) => x.item_id === itemId); Object.assign(si, patch); save(); },
    async removeFromShow(showId, itemId) { const s = st.shows.find((x) => x.id === showId); s.show_items = s.show_items.filter((x) => x.item_id !== itemId); save(); },

    async usage(storeId) { return { reads: st.snaps.filter((s) => s.store_id === storeId).length }; },
    async team() { st.team ||= { people: [{ user_id: "me", role: "owner", me: true, email: "guest@demo" }], waiting: [] }; return structuredClone(st.team); },
    async invite(storeId, email, role = "staff") { await this.team(); if (!st.team.waiting.some((i) => i.email === email)) st.team.waiting.push({ id: uid(), email, role }); save(); return { ok: true }; },
    async cancelInvite(id) { st.team.waiting = st.team.waiting.filter((i) => i.id !== id); save(); },
    async removeMember(storeId, userId) { st.team.people = st.team.people.filter((m) => m.user_id !== userId); save(); },
    async deleteAccount() { localStorage.removeItem(K); indexedDB.deleteDatabase("vip_demo_photos"); st = load(); setTimeout(authCb, 50); },
    resetDemo() { localStorage.removeItem(K); indexedDB.deleteDatabase("vip_demo_photos"); location.reload(); },
  };
}
