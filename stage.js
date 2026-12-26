// Stream overlay over the internet: the phone or computer sends a card, overlay.html (a browser source in OBS, anywhere) shows it.
// Uses a Supabase Realtime channel. Nothing is stored. The channel name is a hash of the store's ID, so the overlay link doesn't give the ID away.
export async function stageKey(storeId) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("vault-stage:" + storeId));
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Only what viewers may see goes out: never the stolen flag, cost, or your inventory number.
export const forStream = (c) => { const o = {}; for (const k of ["title", "sub", "set", "number", "variant", "grader", "grade", "cert", "price", "pop", "ladder", "verified"]) if (c?.[k] != null) o[k] = c[k]; if (/^https:\/\//.test(c?.img || "") && c.img.length < 2000) o.img = c.img; return o; };

// Whatnot: buyers can't be told a set's floor, ceiling or average, so nothing about price leaves with the wheel boards. Values stay on the seller's own screen.
export const noMoney = (s) => String(s ?? "").replace(/[~≈]?\s*\$\s?\d[\d,.]*\s*k?\+?/gi, " ").replace(/\s{2,}/g, " ").trim();
export const wheelNote = (s) => (/\$\s?\d|\b(floor|ceiling|average|avg|minimum|min value|guaranteed?|worth|value)\b/i.test(String(s ?? "")) ? "" : String(s ?? ""));
export const forBoard = (b) => ({ title: noMoney(b.title) || "Chase board", note: wheelNote(b.note), items: (b.items || []).map(({ item_id, spots, value, ...x }) => ({ ...x, title: noMoney(x.title), sub: noMoney(x.sub) })) });
export const forPulls = (l) => (l || []).map(({ value, ...p }) => ({ ...p, card: p.card ? noMoney(p.card) : p.card }));
// A card that's in a wheel goes on stream without its price.
export const noWheelPrice = (card, inWheel) => { if (!inWheel || !card) return card; const { price, value, ladder, ...c } = card; return c; };

export function cloudStage(db) {
  let ch = null, key = "", waiting = null;
  const open = async (storeId) => {
    const k = await stageKey(storeId); if (ch && k === key) return ch;
    if (ch) { db.removeChannel(ch); ch = null; }
    const c = db.channel("stage-" + k, { config: { broadcast: { ack: true } } }).on("broadcast", { event: "shown" }, () => waiting?.(true));
    try {
      await new Promise((ok, bad) => {
        const t = setTimeout(() => bad(new Error("Can't reach the stream service. Check your internet.")), 8000);
        c.subscribe((s) => {
          if (s === "SUBSCRIBED") { clearTimeout(t); ok(); }
          else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") { clearTimeout(t); bad(new Error("Stream service didn't connect. Try again.")); }
        });
      });
    } catch (e) { db.removeChannel(c); throw e; }
    ch = c; key = k; return c;
  };
  // Chase board and recent pulls: kept on this device, sent to the overlay on every change. The overlay keeps its own last copy, so OBS can restart.
  const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const cut = (v, n) => String(v ?? "").slice(0, n), numb = (v) => (v == null || v === "" ? null : Number(v) || null);
  const tell = async (storeId, event, payload) => { try { return (await (await open(storeId)).send({ type: "broadcast", event, payload })) === "ok"; } catch { return false; } };
  const board = (id) => jget("vd_board_" + id, { title: "Chase board", note: "", items: [] }), pulls = (id) => jget("vd_pulls_" + id, []);
  const putBoard = async (id, b, just = null) => { localStorage.setItem("vd_board_" + id, JSON.stringify(b));
    const sent = await tell(id, "board", { ...forBoard(b), just_hit: just }); return { ...b, sent }; };
  const putPulls = async (id, l) => { l = l.slice(-20); localStorage.setItem("vd_pulls_" + id, JSON.stringify(l)); await tell(id, "pulls", { list: forPulls(l) }); return l; };
  const owns = (s, n) => String(s || "").split(",").some((p) => { const [a, b] = p.split("-").map((v) => Number(v.trim())); return b ? n >= a && n <= b : n === a; });
  const chase = {
    chaseGet: async (id) => board(id),
    chaseSave: (b, id) => putBoard(id, { title: cut(b?.title || "Chase board", 60), note: cut(b?.note, 80), items: (b?.items || []).slice(0, 30).map((x) => ({ id: String(x.id || Math.random().toString(36).slice(2)), item_id: x.item_id || null,
      title: cut(x.title, 80), sub: cut(x.sub, 80), img: /^(https:|data:image\/)/.test(x.img || "") && x.img.length < 14000 ? x.img : "", value: numb(x.value), spots: String(x.spots ?? "").replace(/[^0-9,\- ]/g, "").slice(0, 60),
      hit: !!x.hit, hit_by: cut(x.hit_by, 40), hit_at: x.hit_at || null })) }),
    async chaseHit(xid, hit, by, id) { const b = board(id), x = b.items.find((i) => i.id === xid); if (!x) throw new Error("Not on the board");
      Object.assign(x, { hit: !!hit, hit_by: hit ? cut(by, 40) : "", hit_at: hit ? new Date().toISOString() : null }); return putBoard(id, b, hit ? x.id : null); },
    async chaseSpot(spot, by, id) { const n = Number(spot), b = board(id), x = b.items.find((i) => !i.hit && owns(i.spots, n));
      await putPulls(id, [...pulls(id), { spot: n, by: cut(by, 40), card: x?.title || null, value: x?.value ?? null, hit: !!x }]);
      if (!x) return { hit: false, spot: n }; await chase.chaseHit(x.id, true, by, id); return { hit: true, spot: n, card: x.title }; },
    pullsGet: async (id) => pulls(id), pullsClear: (id) => putPulls(id, []),
    pullAdd: (p, id) => putPulls(id, [...pulls(id), { spot: numb(p?.spot), by: cut(p?.by, 40), card: cut(p?.card, 80) || null, value: numb(p?.value), hit: !!p?.hit }]),
  };
  return {
    chase,
    link: async (storeId, page = "overlay.html") => new URL(page + "?k=" + (await stageKey(storeId)), location.href.split(/[?#]/)[0]).href,
    // { shown: true } once an open overlay says it put the card up, { shown: false } if none answers
    async push(card, storeId) {
      const c = await open(storeId);
      const heard = new Promise((ok) => { waiting = ok; setTimeout(() => ok(false), 2500); });
      const r = await c.send({ type: "broadcast", event: "card", payload: forStream(card) });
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
  c.on("broadcast", { event: "card" }, ({ payload }) => { show(payload); c.send({ type: "broadcast", event: "shown", payload: {} }); }).subscribe();
  return c;
}
