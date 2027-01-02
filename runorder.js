// Running a show one item at a time: who's up next, and how it's going. No screen code here, so it can be tested on its own.
// rows: [{ id, pos, sold }] in any order   from: position you're at   skipped: Set of ids passed over
export function nextUp(rows, from = -Infinity, skipped = new Set()) {
  const open = rows.filter((r) => !r.sold).sort((a, b) => a.pos - b.pos);
  return open.find((r) => r.pos > from && !skipped.has(r.id)) || open.find((r) => !skipped.has(r.id)) || open.find((r) => r.pos > from) || open[0] || null;   // the ones you passed come back round at the end
}
// Dollars an hour since the first sale. Nothing until it means something (10 minutes and 2 sales), nor for a show left open for days.
export function pace(sales, now = Date.now()) {
  const t = sales.map((s) => Date.parse(s.at)).filter((x) => x > 0 && x <= now); if (t.length < 2) return null;
  const h = (now - Math.min(...t)) / 36e5; if (h < 1 / 6 || h > 12) return null;
  return Math.round(sales.reduce((a, s) => a + (Number(s.price) || 0), 0) / h);
}
