// Trade check: what each side is worth, and how a finished trade is written down. No screen code, no prices looked up here.
const cents = (v) => Math.max(0, Math.round((Number(v) || 0) * 100));
// Split an amount by weight so the pieces always add back up to the penny. No weights: evenly.
export function splitBy(total, weights) {
  const n = weights.length; if (!n) return []; const T = cents(total), w = weights.map((x) => Math.max(0, Number(x) || 0)), W = w.reduce((a, b) => a + b, 0), raw = w.map((x) => (W ? (T * x) / W : T / n)), out = raw.map(Math.floor);
  let left = T - out.reduce((a, b) => a + b, 0); for (const [k] of raw.map((x, i) => [i, x - Math.floor(x)]).sort((a, b) => b[1] - a[1])) { if (left-- <= 0) break; out[k]++; }
  return out.map((x) => x / 100);
}
// give / get: [{ value }]   cashOut: cash you add   cashIn: cash they add
export function tradeMath({ give = [], get = [], cashIn = 0, cashOut = 0 }) {
  const sum = (l) => l.reduce((a, x) => a + cents(x.value), 0), out = sum(give) + cents(cashOut), inn = sum(get) + cents(cashIn), diff = inn - out, near = Math.max(100, Math.round(Math.max(out, inn) * 0.05));
  return { give: out / 100, get: inn / 100, diff: diff / 100, pct: out ? Math.round((diff / out) * 100) : null, unknown: [...give, ...get].filter((x) => !(Number(x.value) > 0)).length,
    verdict: !out && !inn ? "" : Math.abs(diff) <= near ? "even" : diff > 0 ? "up" : "down" };   // within 5% (or a dollar) is an even trade: prices are estimates
}
// The books: what you gave counts as sold for what you got for it (their items plus cash in, less cash you added); what you got costs what it's worth.
export function settleTrade({ give = [], get = [], cashIn = 0, cashOut = 0 }) {
  const got = (get.reduce((a, x) => a + cents(x.value), 0) + cents(cashIn) - cents(cashOut)) / 100;
  return { sold: splitBy(got, give.map((x) => x.value)), cost: get.map((x) => cents(x.value) / 100) };
}
