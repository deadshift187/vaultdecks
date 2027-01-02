// Sales made while the internet was out: they wait on this phone and go in by themselves. One per item, and never over someone else's sale.
export function saleQueue(key, box = globalThis.localStorage) {
  const list = () => { try { const l = JSON.parse(box.getItem(key)); return Array.isArray(l) ? l : []; } catch { return []; } };
  const put = (l) => { l.length ? box.setItem(key, JSON.stringify(l)) : box.removeItem(key); return l; };
  const was = (e) => { const x = list().find((y) => y.id === e.id); return x?.maybe ? { ...e, maybe: true, prev: [...new Set([...(x.prev || []), x.price])].filter((p) => Number(p) !== Number(e.price)) } : e; };   // an earlier one may still reach the server: remember every price that's ours
  return { list, add: (e) => put([...list().filter((x) => x.id !== e.id), was(e)]), drop: (id) => put(list().filter((x) => x.id !== id)), mark: (id, patch) => put(list().map((x) => (x.id === id ? { ...x, ...patch } : x))) };
}
export const netDown = (m) => /load failed|failed to fetch|networkerror|network request|timed? ?out/i.test(m || "");
export const inTime = (p, ms = 10000) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error("timed out")), ms); })]).finally(() => clearTimeout(t)); };
// What to do with a waiting sale, given how the item stands on the server now. maybe = it was sent once without an answer; undo = the seller took it back.
export function settle(e, it, now = Date.now()) {
  const ours = [e.price, ...(e.prev || [])].map(Number), sold = it?.status === "sold", mine = sold && ours.includes(Number(it.sold_price));
  if (e.undo) return mine ? "unsell" : e.maybe && it && !sold && now - (e.undoAt || 0) < 60000 ? "wait" : "drop";   // a slow one can still land for a little while
  if (!it) return "clash";
  if (sold) return Number(it.sold_price) === ours[0] ? "done" : mine ? "send" : "clash";
  return ["merged", "cancelled", "returned"].includes(it.status) ? "clash" : "send";
}
// Fresh data from the server doesn't know about waiting sales (or take-backs) yet: show them the way the seller left them.
export function withWaiting(items, shows, list) {
  const by = new Map(list.filter((e) => !e.clash).map((e) => [e.id, e])); if (!by.size) return { items, shows };
  const none = { sold_price: null, buyer: null };
  return { items: items.map((i) => { const e = by.get(i.id), s = e && settle(e, i); return s === "unsell" ? { ...i, status: "in_hand", sold_price: null, sold_on: null, sold_at: null, fees: null, ship_cost: null, profit: null } : s === "send" ? { ...i, status: "sold", sold_price: e.price, sold_on: e.on, sold_at: e.at, fees: e.fees, ...(e.profit != null ? { profit: e.profit } : {}) } : i; }),
    shows: shows.map((s) => (![...by.values()].some((e) => e.show === s.id) ? s : { ...s, show_items: (s.show_items || []).map((x) => { const e = by.get(x.item_id); if (e?.show !== s.id) return x; const mine = x.sold_price != null && [e.price, ...(e.prev || [])].map(Number).includes(Number(x.sold_price));
      return e.undo ? (mine ? { ...x, ...none } : x) : x.sold_price == null || mine ? { ...x, sold_price: e.price, buyer: e.buyer } : x; }) })) };
}
// Sends what's waiting. get() = the items as the server has them now. Stops at the first dropped connection; anything else stays, with the reason.
// The server is asked to sell only if nobody else has (sellIfOpen), and to take back only our own sale (unsell).
export async function sendSales(q, get, be, onSent) {
  const wait = q.list().filter((e) => !e.clash); if (!wait.length) return { sent: 0, clash: 0 };
  const have = new Map((await get()).map((i) => [i.id, i])); let sent = 0, clash = 0; const now = (id) => q.list().find((x) => x.id === id);
  for (const { id } of wait) {
    const e = now(id); if (!e || e.clash) continue;   // taken back while we were sending
    const it = have.get(id), s = settle(e, it), ours = [e.price, ...(e.prev || [])];
    if (s === "wait") continue; if (s === "drop") { q.drop(id); continue; }
    if (s === "clash") { clash++; q.mark(id, { clash: it?.status === "sold" ? `already sold for $${Number(it.sold_price)}` : it ? `it's marked ${it.status}` : "it isn't in your inventory anymore" }); continue; }
    try {
      if (s === "unsell") { await inTime(be.unsell(id, ours, e.show)); q.drop(id); continue; }
      if (s === "send") { q.mark(id, { maybe: true }); if (!(await inTime(be.sellIfOpen(id, { price: e.price, on: e.on, fees: e.fees, ship: e.ship, show: e.show, buyer: e.buyer, at: e.at }, it.status === "sold" ? e.prev : [])))) continue; }   // somebody got there first: the next look says who
      else if (e.show) await inTime(be.updateShowItem(e.show, id, { sold_price: e.price, buyer: e.buyer }));
      const n = now(id); if (n && !n.undo && n.at === e.at) { q.drop(id); sent++; onSent?.(id); }   // taken back or resold meanwhile: the next look settles that
    } catch (x) { if (netDown(x.message) || /jwt|token|auth|sign(ed)? in|session|unavailable|too many/i.test(x.message)) break;   // not this sale's fault: keep it waiting
      if (!e.undo) { clash++; q.mark(id, { clash: x.message }); } }
  }
  return { sent, clash };
}
