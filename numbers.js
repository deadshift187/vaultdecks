// Winner picks a number: printable cross-off sheets and number stickers for stacks of packs and raw cards. Never a price: this gets held up on camera.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const noMoney = (t) => String(t ?? "").replace(/\s*[×x@]?\s*\$\s*\d[\d,.]*/g, "").replace(/\s{2,}/g, " ").trim();   // a wheel show is named "Wheel 500 × $20" by default
export const MAX = 1000;
export const cleanStacks = (list) => { const used = new Set(); return (list || []).map((s) => { const full = (noMoney(s.name) || "Spots").slice(0, 60); let name = full, k = 2; while (used.has(name)) name = full.slice(0, 56) + " " + k++;   // two long names cut to the same words still get their own stack
  const n = Math.min(MAX, Math.max(0, Math.floor(Number(s.n) || 0))); if (n) used.add(name); return { name, n }; }).filter((s) => s.n > 0); };
// Anything with more than one in the wheel gets its own stack (same name = one stack); spots nothing is picked for are the raw cards.
export function stacksFor({ spots = 0, binders = 0, rows = [], sets = [] }) {
  const by = new Map(), inSet = new Set(sets.flatMap((s) => s.ids));
  let used = binders + sets.reduce((a, s) => a + (s.units || 1), 0);
  for (const r of rows) { if (inSet.has(r.id)) continue; const u = r.units || 1; used += u; if (u > 1) by.set(r.name, (by.get(r.name) || 0) + u); }
  const out = [...by].map(([name, n]) => ({ name, n })); if (spots > used) out.push({ name: "Raw cards", n: spots - used });
  return cleanStacks(out);
}
// Letter-size label sheets: 5160 = 30 a page (1 x 2 5/8 in), 5167 = 80 a page (1/2 x 1 3/4 in).
export const LABELS = { small: { per: 80, cols: 4, w: 1.75, h: 0.5, gap: 0.3, left: 0.3, top: 0.5, big: 15, sub: 7 }, large: { per: 30, cols: 3, w: 2.625, h: 1, gap: 0.125, left: 0.1875, top: 0.5, big: 30, sub: 10 } };
export const pagesFor = (stacks, size) => Math.ceil(cleanStacks(stacks).reduce((a, s) => a + s.n, 0) / LABELS[size].per);
export function sheetHtml(title, stacks) {
  title = noMoney(title);
  return `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:letter;margin:.5in}body{margin:0;font-family:system-ui,Arial,sans-serif;color:#000;background:#fff}section{break-after:page}section:last-child{break-after:auto}h1{font-size:20pt;margin:0 0 2pt}p{margin:0 0 8pt;font-size:10pt}.g{display:grid;grid-template-columns:repeat(14,1fr)}.g b{height:.4in;display:grid;place-items:center;border:1px solid #000;margin:0 -1px -1px 0;font-size:13pt;break-inside:avoid}</style>` +
    cleanStacks(stacks).map((s) => `<section><h1>${esc(s.name)}</h1><p>${s.n === 1 ? "1 number" : `1 to ${s.n}`}. Cross each one off when it's picked. ${esc(title)}</p><div class="g">${Array.from({ length: s.n }, (_, i) => `<b>${i + 1}</b>`).join("")}</div></section>`).join("");
}
export function labelHtml(title, stacks, size) {
  title = noMoney(title); const L = LABELS[size], all = cleanStacks(stacks).flatMap((s) => Array.from({ length: s.n }, (_, i) => [s.name, i + 1])), pages = [];
  for (let k = 0; k < all.length; k += L.per) pages.push(all.slice(k, k + L.per));
  return `<!doctype html><meta charset="utf-8"><title>${esc(title)} stickers</title><style>@page{size:letter;margin:0}body{margin:0;font-family:system-ui,Arial,sans-serif;color:#000;background:#fff}section{box-sizing:border-box;width:8.5in;height:10.98in;padding:${L.top}in 0 0 ${L.left}in;overflow:hidden;display:grid;grid-template-columns:repeat(${L.cols},${L.w}in);column-gap:${L.gap}in;grid-auto-rows:${L.h}in;align-content:start;break-after:page}section:last-child{break-after:auto}div{overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05;text-align:center}b{font-size:${L.big}pt}span{font-size:${L.sub}pt;max-width:92%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}</style>` +
    pages.map((p) => `<section>${p.map(([n, i]) => `<div><b>${i}</b><span>${esc(n)}</span></div>`).join("")}</section>`).join("");
}
