// How much to trust an item's price. Free: uses what's already saved (PriceCharting sales count, the price-source note, age).
// Returns { level: "set" | "solid" | "ok" | "thin" | "guess" | null, label } — label is short, e.g. "solid · 410 sales".
export function priceConfidence(i, now = Date.now()) {
  if (!(i?.market > 0)) return { level: null, label: "" };
  const src = String(i.market_src || i.comps?.source || "");
  const age = Math.floor((now - Date.parse(i.comps?.at || i.received_at || i.created_at || now)) / 864e5);
  const old = age > 30 ? ` · ${age}d old` : "";
  if (i.price_locked || /^set by/i.test(src)) return { level: "set", label: "set by you" };
  if (/^you typed it$/i.test(src)) return { level: "typed", label: "you typed it" + old };   // their own number, not a guess by the app
  if (/^from your list$/i.test(src)) return { level: "typed", label: "from your list" + old };
  // No price found at all; the worth shown is only the floor (grading + shipping) the app filled in.
  if ("comp_market" in i && i.comp_market == null && i.worth_lifted) return { level: "guess", label: "floor · no sales price found" };
  if (/\b(estimate|thin comps|no direct sale|closest|retail ask|similar|snippets?)\b|\(thin\)/i.test(src)) return { level: "guess", label: "guess · few or no real sales" + old };
  // Sales count: PriceCharting volume, "108 sales", "median of last 10", or a list of sold prices in the note.
  let n = Number(i.comps?.count) || 0;
  const said = src.match(/(\d+)\s+sales\b/i) || src.match(/last\s+(\d+)\b/i);
  if (said) n = Math.max(n, Number(said[1]));
  if (!n) {   // a list of sold prices after "sold ...:" — "$56, $60, $61" or "79 Dec 9, 82 Nov 21" or "325,305,244"
    const list = src.match(/sold[^:]*:\s*([^|(]+)/i)?.[1] || "";
    n = list.split(/[,;]/).filter((x) => /\d/.test(x)).length;
  }
  if (!n && /ebay sold/i.test(src)) return { level: "ok", label: "ok · from eBay sold listings" + old };
  if (!n) return { level: "guess", label: "guess · no sales count" + old };
  let level = n >= 20 ? "solid" : n >= 5 ? "ok" : "thin";
  if (age > 90 && level === "solid") level = "ok";   // lots of sales, but long ago
  return { level, label: `${level} · ${n} sale${n === 1 ? "" : "s"}${old}` };
}
