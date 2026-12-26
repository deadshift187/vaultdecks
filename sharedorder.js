// Several things out of one box can belong to one online order ("Mew ex SSR + SR (pair)", a lot, a bundle).
// They all claim that order and its full price is split across them, right to the cent.
import { splitCost } from "./ordersplit.js";

const norm = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const cardNo = (v) => norm(v).split(" ")[0].replace(/^0+(?=\d)/, "");
// Does the listing itself say it's more than one thing?
export const isMulti = (o) => (o?.qty || 1) > 1 || /\+/.test(o?.card_number || "")
  || /\b(pair|duo|trio|both|lot|bundle|set of \d+|\d+ ?x|x ?\d+|(two|three|four|five|\d+) (cards|slabs|packs|graded))\b|\s[+&]\s/i.test(`${o?.title || ""} . ${o?.notes || ""}`);

function strong(c) {
  const why = (c.why || []).join(" | "), n = why.match(/name (\d+)\/(\d+) words/);
  return /number matches|cert matches|barcode matches/.test(why) || (n ? n[1] / n[2] >= 0.66 : /name matches/.test(why));
}
// A listing for one exact card can't cover a card with a different number, unless the listing says it's a lot.
const fits = (r, o) => isMulti(o) || !o?.card_number || !r?.number || cardNo(o.card_number) === cardNo(r.number);

export const orderTotal = (o) => (o?.cost == null ? null : Math.round(o.cost * Math.max(o.qty || 1, 1) * 100) / 100);
export function shares(o, n) {
  const t = orderTotal(o);
  return t ? splitCost(Array.from({ length: n }, (_, id) => ({ id, qty: 1 })), t).map((x) => x.cost) : Array(n).fill(t);
}

// Matches as the matcher left them (one claim per order) -> matches where box-mates share. Never changes its input.
export function shareMatches(list, matches, items) {
  const out = list.map((_, i) => ({ ...(matches?.[i] || {}) })), byId = new Map((items || []).map((x) => [x.id, x]));
  const top = list.map((r, i) => out[i].best ? null
    : (out[i].candidates || []).find((c) => c.score >= 40 && strong(c) && byId.has(c.item_id) && fits(r, byId.get(c.item_id))) || null);
  const votes = {};
  for (const m of [...out.map((x) => x.best), ...top]) if (m) votes[m.item_id] = (votes[m.item_id] || 0) + 1;
  top.forEach((c, i) => { if (c && votes[c.item_id] > 1) out[i].best = c; });
  const groups = {};
  out.forEach((m, i) => { if (m.best) (groups[m.best.item_id] ||= []).push(i); });
  for (const [id, ix] of Object.entries(groups)) {
    if (ix.length < 2) continue;
    const o = byId.get(id) || { cost: out[ix[0]].best.cost }, cost = shares(o, ix.length);
    ix.forEach((i, k) => { out[i].best = { ...out[i].best, cost: cost[k], shared: { n: ix.length, total: orderTotal(o) } }; });
  }
  return out;
}

// Same grader, certs in a row (165139164, 165139165): worth keeping together.
export function sequential(reads) {
  const c = reads.map((r) => (/^\d{6,12}$/.test(String(r.cert || "")) ? Number(r.cert) : NaN)).sort((a, b) => a - b);
  return reads.length > 1 && new Set(reads.map((r) => norm(r.grader))).size === 1 && c.every((v, i) => Number.isFinite(v) && (!i || v === c[i - 1] + 1));
}

// Picks that point at the same order: the first checks that order in, the rest become their own items (never overwrite each other).
export function planShared(picks, items) {
  const byId = new Map((items || []).map((x) => [x.id, x])), groups = {}, send = picks.map((p) => ({ ...p }));
  send.forEach((p, i) => { if (!p.skip && p.match_item_id) (groups[p.match_item_id] ||= []).push(i); });
  const shared = [];
  for (const [id, ix] of Object.entries(groups)) {
    const o = byId.get(id);
    if (ix.length < 2 || !o) continue;
    const typed = ix.map((i) => send[i].cost), ok = typed.every((v) => v != null && v !== "");
    const cost = ok ? typed.map(Number) : shares(o, ix.length);
    ix.forEach((i, k) => { send[i].cost = cost[k]; send[i].qty = 1; if (k) send[i].match_item_id = null; });
    shared.push({ order: { ...o }, ix, cost });
  }
  return { send, shared };
}

// What to write on each item once logged. reads / picks / rows are in the same order.
export function sharedPatches({ order: o, cost }, reads, picks, rows, cloud) {
  const total = orderTotal(o), skus = rows.map((r) => r.sku).filter(Boolean).join(" + ");
  const note = [`Bought together${o.order_no ? ` on order ${o.order_no}` : ""}: ${skus}${total ? `, $${total.toFixed(2)} split ${rows.length} ways` : ""}.`,
    sequential(reads) ? "Sequential certs: keep them together." : ""].filter(Boolean).join(" ");
  return rows.map((row, k) => {
    const r = reads[k], p = { cost: cost[k], notes: [note, row.notes].filter(Boolean).join(" | ") };
    if (k === 0) {   // the order's own row described the whole lot: make it this one piece
      Object.assign(p, { qty: 1, title: picks[k].title || r.title || row.title });
      for (const [to, from] of [["set_name", r.set_name], ["card_number", r.number], ["variant", r.variant], ["language", r.language], ["year", r.year],
        ["brand", r.brand], ["grader", r.grader], ["grade", picks[k].grade || r.grade], ["cert", r.cert]]) if (from) p[to] = from;
      if (o.title && o.title !== p.title) p.notes += ` | Listing: ${o.title}`;
    } else if (cloud) {
      if (o.order_id) p.order_id = o.order_id;
    } else for (const f of ["order_no", "seller", "order_platform", "acquired", "source"]) if (o[f]) p[f] = o[f];
    return p;
  });
}

// Back-to-back certs from the same grader, any grade. Puts the run on each item:
// { ids, certs, worth, paid, tens }. tens = the back-to-back 10s this slab is part of (the rare kind), else null.
const LIVE = ["in_hand", "listed", "in_transit"], certOk = (i) => i.grader && /^\d{6,12}$/.test(String(i.cert || ""));
const isTen = (i) => /(^|\s)10(\s|$)/.test(String(i.grade || ""));
function runsOf(list) {
  const xs = list.filter(certOk).map((i) => ({ i, g: norm(i.grader), n: Number(i.cert) })).sort((a, b) => (a.g < b.g ? -1 : a.g > b.g ? 1 : a.n - b.n));
  const out = [];
  for (const x of xs) {
    const run = out[out.length - 1], last = run?.[run.length - 1];
    if (last && last.g === x.g && x.n === last.n) continue;   // the same cert saved twice is one slab
    if (last && last.g === x.g && x.n === last.n + 1) run.push(x); else out.push([x]);
  }
  return out.filter((r) => r.length > 1).map((r) => r.map((x) => x.i));
}
export function markSets(items) {
  for (const xs of runsOf(items.filter((i) => !i.owner && LIVE.includes(i.status)))) {
    const sum = (f) => xs.reduce((a, x) => a + (Number(x[f]) || 0), 0);
    const base = { ids: xs.map((x) => x.id), certs: xs.map((x) => String(x.cert)), worth: xs.every((x) => x.market > 0) ? sum("market") : null, paid: sum("cost") };
    xs.forEach((x, k) => {
      let a = k, b = k;
      if (isTen(x)) { while (a > 0 && isTen(xs[a - 1])) a--; while (b < xs.length - 1 && isTen(xs[b + 1])) b++; }
      x.seq = { ...base, tens: b > a ? base.ids.slice(a, b + 1) : null };
    });
  }
  return items;
}
export const setWord = (n) => (n === 2 ? "pair" : `set of ${n}`);

// A slab being scanned in: which slabs you own, or others in the same scan, sit right next to it by cert?
export function nextTo(read, items, reads = []) {
  if (!certOk(read)) return { owned: [], scan: [] };
  const own = items.filter((i) => !i.owner && LIVE.includes(i.status) && String(i.cert) !== String(read.cert));
  const run = runsOf([read, ...own, ...reads.filter((r) => r !== read)]).find((r) => r.includes(read)) || [];
  return { owned: run.filter((x) => own.includes(x)), scan: run.filter((x) => x !== read && !own.includes(x)), tens: run.length > 1 && run.every(isTen) };
}


// A Japanese or Chinese card name can't be found by typing "mew": use the English name from the price list when it's the same card.
export function englishTitle(it) {
  const t = it.title || "", pr = String(it.comps?.product || "").split(" · ")[0], no = (pr.match(/#(\S+)/) || [])[1];
  if (!/[\u3040-\u30ff\u4e00-\u9fff]/.test(t) || !no || !it.number || cardNo(no) !== cardNo(it.number)) return t;
  return pr.replace(/\s*#\S+.*$/, "").trim() || t;
}
