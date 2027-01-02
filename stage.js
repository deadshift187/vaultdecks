// Stream overlay over the internet: the phone or computer sends a card, overlay.html (a browser source in OBS, anywhere) shows it.
// Uses a Supabase Realtime channel. Nothing is stored. The channel name is a hash of the store's ID, so the overlay link doesn't give the ID away.
export async function stageKey(storeId) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("vault-stage:" + storeId));
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Only what viewers may see goes out: never the stolen flag, cost, or your inventory number.
export const forStream = (c) => { const o = {}; for (const k of ["title", "sub", "set", "number", "variant", "grader", "grade", "cert", "price", "pop", "ladder", "verified"]) if (c?.[k] != null) o[k] = c[k]; if (c?.hold) o.hold = true; if (c?.next) { const n = noMoney(String(c.next).slice(0, 80)); if (n) o.next = n; } if (c?.sold) o.sold = c.sold === true ? true : String(c.sold).slice(0, 40); if ((/^https:\/\//.test(c?.img || "") && c.img.length < 2000) || (/^data:image\/(jpeg|png|webp);base64,/.test(c?.img || "") && c.img.length < 90000)) o.img = c.img; return o; };

// Whatnot: buyers can't be told a set's floor, ceiling or average, so nothing about price leaves with the wheel boards. Values stay on the seller's own screen.
const PRICE = String.raw`(?:us|ca|au)?\s?[$€£¥]\s?\d[\d,.]*\s*k?\+?|\d[\d,.]*\s*k?\s?(?:[$€£¥](?!\s?\d)|(?:dollars?|bucks?|usd|eur|gbp)\b)|\b\d+(?:\.\d+)?k\b\+?`;
const TALK = String.raw`\b(?:floors?|ceilings?|averages?|avg|worth|valued?|values|ev|min(?:imum)?(?: value)?|guaranteed?)\b`;
export const noMoney = (s) => String(s ?? "").replace(new RegExp(`${TALK}(?:\\s+(?:at|of|is))?\\s*[:=~≈]?\\s*(?:${PRICE}|\\d[\\d,.]*)|[~≈]?\\s*(?:${PRICE})`, "gi"), " ").replace(/\s{2,}/g, " ").trim();
export const wheelNote = (s) => (new RegExp(`${PRICE}|${TALK}`, "i").test(String(s ?? "")) ? "" : String(s ?? ""));
// The seller's own item a card on screen is about: same item, same cert, or for raw cards the same name, set and number.
export function wheelMatch(c, list) {
  const n = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, ""), id = c?.item_id || c?.id, no = (v) => n(String(v || "").split("/")[0]).replace(/^0+/, "");
  const num = (i) => i.card_number ?? i.number, near = (a, b) => a && b && (a === b || a.includes(b) || b.includes(a));
  return (list || []).some((i) => { if ((id && id === i.id) || (c?.cert && n(i.cert) === n(c.cert))) return true;
    if (!c?.title || (c.cert && (i.cert || !i.grader))) return false;   // a slab with its own cert only matches by name when yours has no cert saved
    if (no(c.number) && no(c.number) === no(num(i)) && near(n(c.set), n(i.set_name))) return true;   // same set and number, however the name is written
    return n(c.title) === n(i.title) && (!c.set || !i.set_name || near(n(c.set), n(i.set_name))) && (!c.number || !num(i) || no(c.number) === no(num(i))); });
}
export const forBoard = (b) => ({ title: noMoney(b.title) || "Chase board", note: wheelNote(b.note), items: (b.items || []).map(({ item_id, spots, value, ...x }) => ({ ...x, title: noMoney(x.title), sub: noMoney(x.sub) })) });
// Who gets what, for packing: one entry per buyer (Mike, mike and @mike are the same person), spots in order. No name = its own group at the end.
export function byBuyer(l) {
  const m = new Map(); for (const p of l || []) { const who = String(p.by || "").trim().replace(/^@/, ""), k = who.toLowerCase(); if (!m.has(k)) m.set(k, { who, got: [] }); m.get(k).got.push(p); }
  return [...m.values()].map((b) => ({ ...b, got: [...b.got].sort((a, c) => (a.spot ?? 1e9) - (c.spot ?? 1e9)) })).sort((a, b) => (!a.who - !b.who) || a.who.localeCompare(b.who, undefined, { sensitivity: "base" }));
}
// One buyer's things as lines to pack: picked numbers from the same stack go on one line, in order. ids = the pulls behind each line.
export function packLines(got) {
  const m = new Map(); (got || []).forEach((p, i) => { const k = p.pick ? "s" + p.pick[0] : "p" + (p.id || i); if (!m.has(k)) m.set(k, { name: p.pick ? p.pick[0] : p.card || "Base pull", nums: [], spot: p.pick ? null : p.spot ?? null, hit: !!p.hit, ids: [] }); const x = m.get(k); if (p.pick) x.nums.push(p.pick[1]); x.ids.push(p.id || "s" + (p.spot ?? i)); });
  const l = [...m.values()]; for (const x of l) x.nums.sort((a, b) => a - b); return [...l.filter((x) => x.hit), ...l.filter((x) => !x.hit && !x.nums.length), ...l.filter((x) => !x.hit && x.nums.length)].map((x) => ({ ...x, text: x.nums.length ? `${x.nums.length > 1 ? x.nums.length + " × " : ""}${x.name} ${x.nums.map((n) => "#" + n).join(", ")}` : `${x.spot != null ? "#" + x.spot + " " : ""}${x.name}` }));
}
export const forPulls = (l) => (l || []).slice(-20).map(({ value, board, pick, id, e, ...p }) => ({ ...p, card: p.card ? noMoney(p.card) : p.card }));
// "Winner picks a number": stacks of packs or raw cards with numbers on them. took = [[number, buyer], ...]
export const cleanPicks = (p) => { const st = (Array.isArray(p?.stacks) ? p.stacks : []).slice(0, 60).map((x) => { const n = Math.min(1000, Math.max(0, Math.floor(Number(x?.n) || 0))), seen = new Set();
  return { name: noMoney(x?.name).slice(0, 60) || "Spots", n, took: (Array.isArray(x?.took) ? x.took : []).filter((t) => Number.isInteger(t?.[0]) && t[0] > 0 && t[0] <= n && !seen.has(t[0]) && seen.add(t[0])).map((t) => [t[0], String(t[1] || "").slice(0, 40)]) }; }).filter((x) => x.n > 0);
  return { stacks: st, show: Number.isInteger(p?.show) && st[p.show] ? p.show : -1, ...(p?.wheel ? { wheel: String(p.wheel).slice(0, 60) } : {}) }; };   // wheel = the show these numbers belong to
// What viewers get: one stack's name, its numbers and which are gone. Nothing at all when no stack is up.
export const forPicks = (p, last = null, k = cleanPicks(p).show) => { const x = cleanPicks(p).stacks[k]; return x ? { name: x.name, n: x.n, took: x.took.map((t) => t[0]), ...(last ? { last: last[0], by: last[1] } : {}) } : {}; };
// A card that's in a wheel goes on stream without its price.
export const noWheelPrice = (card, inWheel) => { if (!inWheel || !card) return card; const { price, value, ladder, ...c } = card; return c; };

// Two copies of one store that haven't seen each other. mine and theirs = { at, setup, board, pulls, picks }; unsent = ids of pulls only this device has.
// mine also says what was done here: gone = pulls off the list, wiped = the ones that went with Clear (their spots stay used), cleared = when, fresh = it never saw the
// cloud's copy, touch = { set: [setting names], board, picks, show } changed by hand here. No touch = an older app: the newest copy decides.
// Every pull is kept, except ones taken back or cleared; a corrected name beats the older one. Only what was changed here goes over theirs, and
// each count is then put right from the pulls that copy hadn't seen: spots left, chase cards hit, numbers taken.
const holds = (l, pick) => l.some((p) => p.pick && p.pick[0] === pick[0] && p.pick[1] === pick[1]);   // someone still has that number
export function mergeStage(mine, theirs, unsent = []) {
  const newer = mine.fresh || !((theirs.at || 0) > (mine.at || 0)), t = mine.touch || (newer ? { set: Object.keys(mine.setup || {}), board: 1, picks: 1 } : {}), set = (t.set || []).filter((k) => k !== "spots" || newer);
  const ids = (l) => new Set((l || []).map((p) => p.id).filter(Boolean)), have = ids(theirs.pulls), need = new Set(unsent), gone = new Set(mine.gone || []), wiped = new Set(mine.wiped || []), own = new Map((mine.pulls || []).filter((p) => p.id).map((p) => [p.id, p]));
  const pulls = [...(mine.cleared > (theirs.at || 0) ? [] : theirs.pulls || []).filter((p) => !p.id || !gone.has(p.id)).map((p) => { const m = own.get(p.id); return (m?.e || 0) > (p.e || 0) ? m : p; }), ...(mine.pulls || []).filter((p) => p.id && need.has(p.id) && !have.has(p.id))], kept = ids(pulls);
  const from = (k, hand) => (mine[k] && (!theirs[k] || (hand && newer)) ? mine : theirs), B = from("board", t.board), P = from("picks", t.picks), S = !theirs.setup || (mine.setup && set.includes("spots")) ? mine : theirs;
  const out = structuredClone({ setup: theirs.setup ? { ...theirs.setup, ...Object.fromEntries(set.filter((k) => mine.setup && k in mine.setup).map((k) => [k, mine.setup[k]])) } : mine.setup || null, board: B.board || null, picks: P.picks || null, pulls });
  // back = in that copy's count but off the list now; add = on the list but not in its count
  const fix = (src, back, add) => { const seen = ids(src.pulls); for (const p of src.pulls || []) if (p.id && !kept.has(p.id) && !wiped.has(p.id) && (src === mine || gone.has(p.id))) back(p); for (const p of pulls) if (p.id && !seen.has(p.id)) add(p); };
  const spot = (d) => { const s = out.setup?.spots; if (s) s.left = Math.min(s.total, Math.max(0, s.left + d)); }, card = (p) => p.board && out.board?.items?.find((x) => x.id === p.board), stack = (p) => p.pick && out.picks?.stacks?.find((x) => x.name === p.pick[0]);
  fix(S, () => spot(1), (p) => { if (!(mine.fresh && S === mine && have.has(p.id))) spot(-1); });   // a count typed in by hand on a phone that hadn't loaded is taken as it stands
  fix(B, (p) => { const b = card(p); if (b?.hit) Object.assign(b, { hit: false, hit_by: "", hit_at: null }); }, (p) => { const b = card(p); if (b && !b.hit) Object.assign(b, { hit: true, hit_by: p.by || "" }); });
  fix(P, (p) => { const k = stack(p); if (k && !holds(pulls, p.pick)) k.took = k.took.filter((x) => x[0] !== p.pick[1]); }, (p) => { const k = stack(p); if (k && !k.took.some((x) => x[0] === p.pick[1])) k.took.push([p.pick[1], p.by || ""]); });
  if (t.show && P === theirs && out.picks) out.picks.show = out.picks.stacks.findIndex((x) => x.name === mine.picks?.stacks?.[mine.picks.show]?.name);
  return out;
}
// What the overlay shows and where. The app keeps it on the device and sends it on every change.
export function cleanSetup(s = {}) {
  s = s || {}; const n = (v, d, a, b) => { v = Number(v ?? NaN); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; }, total = Math.round(n(s.spots?.total, 0, 0, 9999));
  return { card: s.card !== false, price: s.price !== false, board: !!s.board, pulls: !!s.pulls, wheel: !!s.wheel, pause: !!s.pause, sound: !!s.sound, pos: /^[tb][lr]$/.test(s.pos || "") ? s.pos : "", size: n(s.size, 1, 0.6, 1.8), hide: n(s.hide, 20, 0, 600), style: s.style === "tag" ? "tag" : "full",
    top: n(s.top, null, 0, 60), stop: n(s.stop, null, 30, 100), guide: n(s.guide, 0, 0, 1e14),   // top and stop: where the overlay may sit, in % down the screen (empty = automatic)
    color: /^#[0-9a-f]{6}$/i.test(s.color || "") ? s.color.toLowerCase() : "", brand: noMoney(String(s.brand ?? "").slice(0, 30)),   // the seller's own look
    banner: String(s.banner ?? "").slice(0, 90), label: String(s.label ?? "").slice(0, 24), ends: n(s.ends, 0, 0, 1e14), spots: total ? { total, left: Math.round(n(s.spots.left, total, 0, total)) } : null };
}
// The timer leaves as seconds to go, so the phone's clock and the stream computer's clock don't have to agree. With a wheel on screen, a banner about price stays home.
export const forSetup = (s, now = Date.now()) => { const { ends, ...c } = cleanSetup(s), wheel = c.wheel || c.board || c.pulls || c.spots; return { ...c, banner: wheel ? wheelNote(c.banner) : c.banner, label: wheel ? wheelNote(c.label) : c.label, guide: c.guide > now ? 1 : 0, left: ends > now ? Math.round((ends - now) / 1000) : 0 }; };

// sync = { load(storeId), save(storeId, state) }: keeps the board, pulls and overlay settings the same on every device in the store. Newest wins.
export function cloudStage(db, sync) {
  let ch = null, key = "", waiting = null, pushes = 0, store = "";
  let opening = null;
  const open = (storeId) => (opening = (opening || Promise.resolve()).catch(() => {}).then(() => open1(storeId)));
  const open1 = async (storeId) => {
    const k = await keyOf(storeId); if (ch && k === key) return ch;
    if (ch) { db.removeChannel(ch); ch = null; }
    store = storeId;
    const c = db.channel("stage-" + k, { config: { broadcast: { ack: true } } }).on("broadcast", { event: "shown" }, ({ payload }) => waiting?.(payload?.id))
      .on("broadcast", { event: "hello" }, () => { if (ch === c) resend(store); });
    try {
      await new Promise((ok, bad) => {
        const t = setTimeout(() => bad(new Error("Can't reach the stream service. Check your internet.")), 8000);
        c.subscribe((s) => {
          if (s === "SUBSCRIBED") { clearTimeout(t); ok(); if (ch === c) resend(store); }   // back after a dropout: the overlay may have asked while we were away
          else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") { clearTimeout(t); bad(new Error("Stream service didn't connect. Try again.")); }
        });
      });
    } catch (e) { db.removeChannel(c); throw e; }
    ch = c; key = k; return c;
  };
  // Chase board and recent pulls: kept on this device, sent to the overlay on every change. The overlay keeps its own last copy, so OBS can restart.
  const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const cut = (v, n) => String(v ?? "").slice(0, n), numb = (v) => (v == null || v === "" ? null : Number(v) || null);
  const tell0 = async (storeId, event, payload) => { try { return (await (await open(storeId)).send({ type: "broadcast", event, payload })) === "ok"; } catch { return false; } };
  // Spots, pulls and the board are already saved here and go out again by themselves on reconnect, so a dead line never holds up the seller: 2.5 s for the first, then no waiting until it answers.
  // And if it didn't get through at all, keep trying until the stream has it.
  let lost = 0, fresh = null, owed = null, wait = 3000;
  const owe = (id) => { if (owed) return; owed = setTimeout(async () => { owed = null; if (await resend(id)) wait = 3000; else { wait = Math.min(30000, wait * 2); owe(id); } }, wait); };
  globalThis.addEventListener?.("online", () => { if (owed) { clearTimeout(owed); owed = null; wait = 500; owe(store); } if (store) unsaved(store); });
  const tell = (storeId, event, payload) => { const p = tell0(storeId, event, payload); let gone = false; if (event === "card") return p;
    // One that got through late may carry old numbers and land after newer ones: send how things stand now, last.
    p.then((ok) => { if (!ok) return owe(storeId); lost = 0; if (gone) { clearTimeout(fresh); fresh = setTimeout(() => resend(storeId), 200); } });
    return Promise.race([p, new Promise((no) => setTimeout(() => no(false), Date.now() - lost < 8000 ? 60 : 2500))]).then((ok) => { if (!ok) { lost = Date.now(); gone = true; } return ok; }); };
  const lset = (k, v) => { try { localStorage.setItem(k, v); } catch { /* full: the server still has it */ } };
  const keyOf = async (id) => { const k = jget("vd_key_" + id, ""); return /^[0-9a-f]{32}$/.test(k) ? k : stageKey(id); };
  const lean = (b) => ({ ...b, items: (b.items || []).map((x) => (/^data:/.test(x.img || "") ? { ...x, img: "" } : x)) });   // small photos stay on the device
  const looked = {}, saving = {}, later = {};
  async function pull(id, fresh) {
    if (!sync || globalThis.navigator?.onLine === false || saving[id] || later[id] || (!fresh && Date.now() - (looked[id] || 0) < 3000)) return; looked[id] = Date.now();
    let r; try { r = await Promise.race([sync.load(id), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 4000))]); } catch { return; }
    if (later[id] || saving[id]) return; if (!r || !(r.at > jget("vd_at_" + id, 0))) { if (r?.at && r.at === jget("vd_at_" + id, 0)) lset("vd_base_" + id, String(r.at)); return unsaved(id); }
    if (dirty(id)) { takeIn(id, { ...mergeStage(mine(id), r, unsent(id)), key: r.key }, Math.max(Date.now(), r.at)); lset("vd_base_" + id, String(r.at)); return blocked[id] ? undefined : changed(id); }
    takeIn(id, r, r.at); lset("vd_base_" + id, String(r.at));
  }
  // unsent = pulls logged here that the cloud hasn't confirmed. base = the cloud copy this device last saw.
  const blocked = {}, dirty = (id) => !!jget("vd_dirty_" + id, 0) || unsent(id).length > 0;   // blocked = this login may not save (staff): keep its own copy, stop asking
  const rid = () => Math.random().toString(36).slice(2, 12), unsent = (id) => jget("vd_unsent_" + id, []), state = (id) => ({ at: jget("vd_at_" + id, 0), key: jget("vd_key_" + id, ""), setup: jget("vd_setup_" + id, null), board: has("vd_board_" + id) ? board(id) : null, pulls: pulls(id), picks: has("vd_picks_" + id) ? picks(id) : null }), mine = (id) => ({ ...state(id), gone: jget("vd_gone_" + id, []), cleared: jget("vd_cleared_" + id, 0), wiped: jget("vd_wiped_" + id, []), fresh: !jget("vd_base_" + id, 0), touch: blocked[id] ? {} : jget("vd_touch_" + id, null) });
  // What the seller changed by hand here and the cloud hasn't got yet. touch(id) alone: a pull was logged, which counts itself.
  const touch = (id, x = {}) => { if (!sync) return; const t = jget("vd_touch_" + id, null) || {}; lset("vd_touch_" + id, JSON.stringify({ ...t, ...x, set: [...new Set([...(t.set || []), ...(x.set || [])])] })); };
  function takeIn(id, r, at) {
    const pics = new Map((board(id).items || []).map((x) => [x.id, x.img]));
    if (r.setup) lset("vd_setup_" + id, JSON.stringify(cleanSetup(r.setup))); if (r.board) lset("vd_board_" + id, JSON.stringify({ ...r.board, items: (r.board.items || []).map((x) => ({ ...x, img: x.img || pics.get(x.id) || "" })) }));
    if (r.pulls) lset("vd_pulls_" + id, JSON.stringify(r.pulls)); if (r.picks) lset("vd_picks_" + id, JSON.stringify(cleanPicks(r.picks))); if (r.key) lset("vd_key_" + id, JSON.stringify(r.key)); lset("vd_at_" + id, String(at));
  }
  const again = {}, soon = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timed out")), ms))]);
  const changed = (id) => { lset("vd_at_" + id, String(Math.max(Date.now(), jget("vd_at_" + id, 0) + 1))); if (!sync) return; lset("vd_dirty_" + id, "1"); if (blocked[id]) return; clearTimeout(later[id]); later[id] = setTimeout(() => { later[id] = null; save(id); }, sync.wait ?? 1200); };
  const tellAfter = {};
  async function save(id) {
    if (blocked[id]) return; if (saving[id]) return void (again[id] ||= setTimeout(() => { again[id] = null; save(id); }, 300)); saving[id] = true; clearTimeout(again[id]); again[id] = null; let ok = false;
    try {
      for (let k = 0; k < 6 && !ok; k++) {
        // Someone else saved since we last looked: put both lists together first, so neither loses a spot. And if they save in this very moment, the cloud says no and we go again.
        const r = await soon(sync.load(id), sync.slow ?? 10000), base = jget("vd_base_" + id, 0);
        if (r?.at && r.at !== base) { takeIn(id, { ...mergeStage(mine(id), r, unsent(id)), key: r.at > jget("vd_at_" + id, 0) ? r.key : jget("vd_key_" + id, "") || r.key }, jget("vd_at_" + id, 0)); tellAfter[id] = true; }
        if (r?.at) lset("vd_base_" + id, String(r.at)); if (r?.at >= jget("vd_at_" + id, 0)) lset("vd_at_" + id, String(r.at + 1));   // clocks differ: ours still has to count as newer
        const now = state(id), ids = unsent(id); ok = (await soon(sync.save(id, { ...now, board: now.board && lean(now.board) }, r?.at ?? null), sync.slow ?? 10000)) !== false;
        if (!ok) { await new Promise((go) => setTimeout(go, 50 + Math.random() * 250)); continue; }
        lset("vd_base_" + id, String(now.at)); lset("vd_unsent_" + id, JSON.stringify(unsent(id).filter((x) => !ids.includes(x)))); if (jget("vd_at_" + id, 0) === now.at) { lset("vd_dirty_" + id, "0"); lset("vd_touch_" + id, "null"); }
      }
      if (!ok) throw new Error("timed out");
    } catch (e) { if (/load failed|failed to fetch|networkerror|network request|timed? ?out/i.test(e?.message || "")) again[id] ||= setTimeout(() => { again[id] = null; save(id); }, sync.retry ?? 15000); else if (/not allowed/i.test(e?.message || "")) blocked[id] = true; }
    saving[id] = false; if (ok && tellAfter[id]) { tellAfter[id] = false; resend(id); }
  }
  const unsaved = (id) => { if (sync && !blocked[id] && !later[id] && !saving[id] && dirty(id)) { clearTimeout(again[id]); again[id] = null; save(id); } };
  const setup = (id) => cleanSetup(jget("vd_setup_" + id, {}));
  // An overlay that just opened (or came back after a dropout) asks for everything again. Only a device that has something answers.
  const has = (k) => { try { return localStorage.getItem(k) != null; } catch { return false; } };
  const resend = async (id) => { await pull(id, true); let ok = true; const put = async (k, ev, f) => { if (has("vd_" + k + "_" + id)) ok = (await tell0(id, ev, f())) && ok; };   // straight sends: a slow one here must not set off another round
    await put("setup", "setup", () => forSetup(setup(id))); await put("board", "board", () => ({ ...forBoard(board(id)), just_hit: null })); await put("pulls", "pulls", () => ({ list: forPulls(pulls(id)) })); await put("picks", "picks", () => forPicks(picks(id))); unsaved(id); return ok; };
  const board = (id) => jget("vd_board_" + id, { title: "Chase board", note: "", items: [] }), pulls = (id) => jget("vd_pulls_" + id, []), picks = (id) => cleanPicks(jget("vd_picks_" + id, {}));
  const putPicks = async (id, p, out) => { p = cleanPicks(p); lset("vd_picks_" + id, JSON.stringify(p)); changed(id); const sent = await tell(id, "picks", out || forPicks(p)); return { ...p, sent }; };
  const putBoard = async (id, b, just = null, pic = "") => { lset("vd_board_" + id, JSON.stringify(b)); changed(id);
    const sent = await tell(id, "board", { ...forBoard(b), just_hit: just, ...(just && /^(https:|data:image\/)/.test(pic || "") && pic.length < 120000 ? { just_img: pic } : {}) }); return { ...b, sent }; };
  const putPulls = async (id, l) => { touch(id); l = l.slice(-1500); const old = new Set(pulls(id).map((p) => p.id)), fresh = l.filter((p) => p.id && !old.has(p.id)).map((p) => p.id); if (sync && fresh.length) lset("vd_unsent_" + id, JSON.stringify([...unsent(id), ...fresh].slice(-1500))); lset("vd_pulls_" + id, JSON.stringify(l)); changed(id); l.sent = await tell(id, "pulls", { list: forPulls(l) }); return l; };
  // One spin used: the "spots left" counter on the stream goes down by itself.
  const spun = async (id) => { const s = setup(id); if (s.spots?.left) await chase.overlaySave({ spots: { ...s.spots, left: s.spots.left - 1 } }, id, true); };
  const owns = (s, n) => String(s || "").split(",").some((p) => { const [a, b] = p.split("-").map((v) => Number(v.trim())); return b ? n >= a && n <= b : n === a; });
  const chase = {
    overlayGet: async (id) => (await pull(id), setup(id)),
    async overlaySave(patch, id, counted = false) { await pull(id); touch(id, counted ? {} : { set: Object.keys(patch || {}) }); const s = cleanSetup({ ...setup(id), ...patch }); lset("vd_setup_" + id, JSON.stringify(s)); changed(id); return { ...s, sent: await tell(id, "setup", forSetup(s)) }; },
    // Is an overlay open anywhere right now?
    async overlayPing(id) { const c = await open(id), n = ++pushes, heard = new Promise((ok) => { waiting = (x) => { if (x === n) ok(true); }; setTimeout(() => ok(false), 2500); }); await c.send({ type: "broadcast", event: "ping", payload: { id: n } }); return heard; },
    // A pretend hit, to see it on the stream. The real board goes back up right after.
    async overlayHit(id, x) { const ok = await tell(id, "board", x); setTimeout(() => tell(id, "board", { ...forBoard(board(id)), just_hit: null }), 2800); return ok; },
    chaseGet: async (id) => (await pull(id), board(id)),
    chaseSave: (b, id) => (touch(id, { board: 1 }), putBoard)(id, { title: cut(b?.title || "Chase board", 60), note: cut(b?.note, 80), items: (b?.items || []).slice(0, 30).map((x) => ({ id: String(x.id || Math.random().toString(36).slice(2)), item_id: x.item_id || null,
      title: cut(x.title, 80), sub: cut(x.sub, 80), img: /^(https:|data:image\/)/.test(x.img || "") && x.img.length < 14000 ? x.img : "", value: numb(x.value), spots: String(x.spots ?? "").replace(/[^0-9,\- ]/g, "").slice(0, 60),
      hit: !!x.hit, hit_by: cut(x.hit_by, 40), hit_at: x.hit_at || null })) }),
    async chaseHit(xid, hit, by, id, pic = "", counted = false) { await pull(id); const b = board(id), x = b.items.find((i) => i.id === xid); if (!x) throw new Error("Not on the board"); touch(id, counted ? {} : { board: 1 });
      Object.assign(x, { hit: !!hit, hit_by: hit ? cut(by, 40) : "", hit_at: hit ? new Date().toISOString() : null }); return putBoard(id, b, hit ? x.id : null, pic); },
    // A hit is the chase card you say they got, or the one that spot number belongs to.
    async chaseSpot(spot, by, id, card = "", pic = "") { await pull(id); const n = Number(spot), b = board(id), low = (v) => String(v || "").trim().toLowerCase(), x = (low(card) && b.items.find((i) => !i.hit && low(i.title) === low(card))) || b.items.find((i) => !i.hit && owns(i.spots, n));
      await spun(id); const out = await putPulls(id, [...pulls(id), { id: rid(), spot: n, by: cut(by, 40), card: x?.title || cut(card, 80) || null, value: x?.value ?? null, hit: !!x, ...(x ? { board: x.id } : {}) }]);
      const miss = out.sent ? {} : { sent: false }; if (!x) return { hit: false, spot: n, ...miss }; await chase.chaseHit(x.id, true, by, id, pic, true); return { hit: true, spot: n, card: x.title, ...miss }; },
    picksGet: async (id) => (await pull(id), picks(id)),
    // New sizes or names. Numbers already gone stay gone in a stack that keeps its name; fresh = start over.
    async picksSet(stacks, id, fresh = false, wheel = fresh ? "" : null) { await pull(id); if (wheel == null) wheel = picks(id).wheel; const was = new Map(fresh ? [] : picks(id).stacks.map((x) => [x.name, x.took])), seen = new Set();
      touch(id, { picks: 1 }); return putPicks(id, { stacks: cleanPicks({ stacks }).stacks.filter((x) => !seen.has(x.name) && seen.add(x.name)).map((x) => ({ ...x, took: was.get(x.name) || [] })), show: -1, wheel }); },
    async picksShow(k, id) { await pull(id); touch(id, { show: 1 }); return putPicks(id, { ...picks(id), show: k }); },
    // The winner said a number: it's crossed off, logged for packing, and one spot comes off the wheel. The stream shows who got it for a few seconds, then the grid goes away.
    async pickTake(k, n, by, id, quiet = false) { await pull(id); const p = picks(id), x = p.stacks[k]; if (!x || !(n > 0 && n <= x.n)) throw new Error("That number isn't in this stack."); const gone = x.took.find((t) => t[0] === n); if (gone) throw new Error(`${n} is already taken${gone[1] ? " by " + gone[1] : ""}.`);
      const t = [n, cut(by, 40)]; x.took.push(t); p.show = -1; touch(id, { show: 1 }); const r = await putPicks(id, p, quiet ? {} : forPicks(p, t, k)); await spun(id);
      const l = await putPulls(id, [...pulls(id), { id: rid(), spot: null, by: t[1], card: `${x.name} #${n}`, value: null, hit: false, pick: [x.name, n] }]); return { ...r, sent: !!(r.sent && l.sent) }; },
    pullsGet: async (id) => (await pull(id), pulls(id)),
    // Correct the last pull (a name or prize typed wrong). The spot count and the board stay as they are.
    async pullFix(p, id) { await pull(id); const l = pulls(id), last = l.at(-1); if (!last) return l; last.by = cut(p.by, 40); last.e = Date.now(); if (!last.board) last.card = cut(p.card, 80) || null; await putPulls(id, l); return l; },
    // Take back the last pull: off the list, the spot comes back, and a chase card it hit goes up again.
    async pullUndo(id) { await pull(id); const l = pulls(id), last = l.pop(); if (!last) return l; if (last.id) lset("vd_gone_" + id, JSON.stringify([...jget("vd_gone_" + id, []), last.id].slice(-2000))); await putPulls(id, l);
      if (last.pick && !holds(l, last.pick)) { const p = picks(id), x = p.stacks.find((y) => y.name === last.pick[0]); if (x) { x.took = x.took.filter((t) => t[0] !== last.pick[1]); await putPicks(id, p); } }   // the number goes back in the stack
      const s = setup(id); if (s.spots && s.spots.left < s.spots.total) await chase.overlaySave({ spots: { ...s.spots, left: s.spots.left + 1 } }, id, true);
      if (last.board && board(id).items.some((x) => x.id === last.board && x.hit)) await chase.chaseHit(last.board, false, "", id, "", true); return l; }, pullsClear: (id) => { lset("vd_cleared_" + id, String(Date.now())); lset("vd_unsent_" + id, "[]"); lset("vd_gone_" + id, JSON.stringify([...jget("vd_gone_" + id, []), ...pulls(id).map((p) => p.id).filter(Boolean)].slice(-2000))); lset("vd_wiped_" + id, JSON.stringify([...jget("vd_wiped_" + id, []), ...pulls(id).map((p) => p.id).filter(Boolean)].slice(-2000))); return putPulls(id, []); },
    pullAdd: async (p, id) => (await pull(id), await spun(id), putPulls)(id, [...pulls(id), { id: rid(), spot: numb(p?.spot), by: cut(p?.by, 40), card: cut(p?.card, 80) || null, value: numb(p?.value), hit: !!p?.hit }]),
  };
  const link = async (storeId, page = "overlay.html") => new URL(page + "?k=" + (await pull(storeId), await keyOf(storeId)), /^https?:/.test(location.protocol) ? location.href.split(/[?#]/)[0] : "https://vaultdeckstcg.com/app/").href;
  return {
    chase,
    // A brand new link: the old one stops working at once (someone left the team, or it got out).
    async newLink(storeId) { await tell(storeId, "card", {}); await tell(storeId, "setup", { ...forSetup({}), pause: true }); const k = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join(""); lset("vd_key_" + storeId, JSON.stringify(k)); touch(storeId); changed(storeId); return link(storeId); },
    clear: (storeId) => tell(storeId, "card", {}),
    link,
    // { shown: true } once an open overlay says it put the card up, { shown: false } if none answers
    async push(card, storeId) {
      const c = await open(storeId), id = ++pushes, s = setup(storeId);
      const heard = new Promise((ok) => { waiting = (x) => { if (x == null || x === id) ok(true); }; setTimeout(() => ok(false), 2500); });
      const r = await c.send({ type: "broadcast", event: "card", payload: { ...forStream(s.price && !s.wheel && !s.spots ? card : noWheelPrice(card, true)), id } });
      if (r !== "ok") throw new Error("The card didn't send. Try again.");
      const shown = await heard; return { ok: true, shown, viewers: shown ? 1 : 0 };
    },
  };
}
// overlay side: chase.html and pulls.html. Shows the last copy at once, then every change.
export function watchBoard(db, key, event, show) {
  const k = `vd_last_${event}_${key}`; try { const d = JSON.parse(localStorage.getItem(k)); if (d) show({ ...d, just_hit: null }); } catch { /* first time */ }
  return db.channel("stage-" + key).on("broadcast", { event }, ({ payload }) => { try { localStorage.setItem(k, JSON.stringify(payload)); } catch { /* full */ } show(payload); }).subscribe();
}
// overlay side
export function watchStage(db, key, show) {
  const c = db.channel("stage-" + key);
  c.on("broadcast", { event: "card" }, ({ payload }) => { const { id, ...d } = payload || {}; show(d); c.send({ type: "broadcast", event: "shown", payload: { id } }); }).subscribe();
  return c;
}
// overlay.html: everything on one link. take = { card, setup, board, pulls }
export function watchOverlay(db, key, take) {
  const c = db.channel("stage-" + key);
  c.on("broadcast", { event: "card" }, ({ payload }) => { const { id, ...d } = payload || {}; take.card(d); c.send({ type: "broadcast", event: "shown", payload: { id } }); })
    .on("broadcast", { event: "ping" }, ({ payload }) => c.send({ type: "broadcast", event: "shown", payload: { id: payload?.id } }));
  for (const e of ["setup", "board", "pulls", "picks"]) c.on("broadcast", { event: e }, ({ payload }) => take[e]?.(payload));
  return c.subscribe((s) => { if (s === "SUBSCRIBED") c.send({ type: "broadcast", event: "hello", payload: {} }); });
}
