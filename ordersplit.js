// One price for a whole box: split it (plus shipping and tax) evenly over every piece, right to the cent.
export const orderOf = (i) => i.order_no || i.attributes?.order_no || "";
export const sameOrder = (list, i) => { const no = orderOf(i); return no ? list.filter((x) => orderOf(x) === no && !x.owner && x.status !== "cancelled") : []; };
export const dollars = (v) => { const n = Number(String(v ?? "").replace(/[$,\s]/g, "")); return Number.isFinite(n) && n > 0 ? n : 0; };

// → [{ id, cost }] where cost is per piece. Leftover cents go one each to the first single-piece rows, so the sum matches.
export function splitCost(list, total) {
  const units = list.reduce((a, i) => a + Math.max(i.qty || 1, 1), 0), cents = Math.round(total * 100);
  if (!units || cents <= 0) return [];
  const base = Math.floor(cents / units); let left = cents - base * units;
  return list.map((i) => { const extra = left > 0 && Math.max(i.qty || 1, 1) === 1 ? 1 : 0; left -= extra; return { id: i.id, cost: (base + extra) / 100 }; });
}
