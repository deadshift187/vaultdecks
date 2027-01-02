// Wheel Builder engine: turns in-hand inventory into a Surprise Set wheel plan.
// Pure functions only (no DOM), so the same math runs in the app and in tests.

export const BOX_PRESETS = [
  ["Slim box (CN)", 15], ["Japanese box", 30], ["English booster box", 36], ["ETB", 9], ["Booster bundle", 6], ["3-pack blister", 3],
];
export const TIERS = [["high", "Chase"], ["mid", "Mid"], ["low", "Low"]];

export const DEFAULTS = {
  spots: 500, price: 20, high: 1, mid: 25,
  binders: 1, binderValue: 499, binderCost: 50, // Vault Decks binders: made in-house, valued $499, ~$50 to make
  highMin: 150, lowMax: 15,            // unit market value: >= highMin is chase, < lowMax is low, between is mid
  supplies: 0.15,                      // sleeve/toploader/bag per spot
  extra: 0,                            // ads, a heavy box's shipping: one amount for the whole wheel
  marginTarget: null,                  // optional target margin, e.g. 0.3
  gapLowCost: 0.75, gapMidCost: 18, gapHighCost: 250, // what a missing unit costs to buy, per tier
  gapLowMkt: 1.5, gapMidMkt: 30, gapHighMkt: 400,
};

const n = (v) => (v == null || v === "" || isNaN(v) ? null : Number(v));

// Packs per box lives on the item's attributes so it works on both backends without a schema change.
export function packsPerBox(it) {
  const a = it.attributes || {};
  const v = n(a.packs_per_box ?? a["Packs per box"]);
  return v && v > 0 ? Math.round(v) : null;
}
export const isBox = (it) => !!packsPerBox(it) || (it.type === "sealed" && /booster box|display|bundle|\betb\b|elite trainer|blister|case|\bbox\b/i.test(`${it.title} ${it.variant || ""}`) && !/blind box|figure|mystery box/i.test(it.title));

// One wheel "unit" = one prize. A box broken into packs yields packs × qty units at box cost / packs each.
export function unitsOf(it) {
  const qty = Math.max(1, Math.round(n(it.qty) || 1));
  const ppb = packsPerBox(it);
  const cost = n(it.cost), market = n(it.market);
  if (ppb) {
    const pm = n(it.attributes?.pack_market);
    return { units: ppb * qty, unitCost: cost == null ? null : cost / ppb, unitMarket: pm ?? (market == null ? null : market / ppb), broken: true, ppb };
  }
  return { units: qty, unitCost: cost, unitMarket: market, broken: false };
}

// ---------------------------------------------------------------- hold / grade / wheel
// Saint's model: hold vintage and nostalgia (WOTC, autos, Lugias, the Pikachu #4 run) for years, grade raws worth it,
// and run everything else through wheels. A plan set on the item (attributes.plan) always wins over the suggestion.
// "pc" = the owner's personal collection: kept apart from the business (not in store value, cost or profit, never wheeled or sold).
export const PLANS = [["pc", "My collection"], ["hold", "Hold"], ["grade", "Grade"], ["sell", "Sell single"], ["wheel", "Wheel"]];
const VINTAGE_SET = /\b(base set|jungle|fossil|team rocket|gym (heroes|challenge)|neo|expedition|aquapolis|skyridge|e-series|split earth|wizards|wotc|vending|premium file|legendary collection|southern islands|1st edition)\b/i;
export function suggestPlan(it) {
  const txt = `${it.title} ${it.set_name || ""} ${it.variant || ""} ${it.notes || ""}`;
  const year = n(it.year), market = n(it.market) || 0, graded = !!(it.grader || it.grade);
  // A known year decides; set names only count when the year is missing ("Team Rocket's" 2025 cards are modern).
  const vintage = year ? year <= 2003 : VINTAGE_SET.test(txt.replace(/rocket's/gi, ""));
  if (/\b(auto|autograph|psa\/dna)\b/i.test(`${txt} ${it.grade || ""} ${it.grader || ""}`) || /authentic/i.test(it.grade || "")) return { plan: "hold", why: "autograph" };
  if (graded && vintage) return { plan: "hold", why: "vintage slab" };
  if (/lugia/i.test(it.title) && graded && market >= 100) return { plan: "hold", why: "Lugia hold" };
  if (/pikachu/i.test(it.title) && /movie|#4|first movie/i.test(txt) && graded) return { plan: "hold", why: "Pikachu #4 run" };
  if (!graded && it.type === "raw" && (/grade/i.test(it.notes || "") || (vintage && market >= 15) || market >= 40)) return { plan: "grade", why: /grade/i.test(it.notes || "") ? "you flagged it" : "worth grading" };
  return { plan: "wheel", why: graded ? (market >= 150 ? "chase" : "slab for wheels") : it.type === "pack" || it.type === "sealed" ? "sealed for wheels" : "wheel filler" };
}
// Back-to-back certs stay off every wheel until the owner approves the set (attributes.seq_ok on each slab),
// even if a slab was put in the wheel pile before anyone noticed the run.
export const needsOk = (it) => !!it.seq && !it.attributes?.seq_ok;
export function planOf(it) { const p = it.attributes?.plan; if (needsOk(it) && (!p || p === "wheel")) return { plan: "hold", why: it.seq.tens ? "sequential 10s, keep together" : "sequential set, needs your OK for wheels", set: false }; return p ? { plan: p, why: "set by you", set: true } : it.seq?.tens ? { plan: "hold", why: "sequential 10s, keep together", set: false } : { ...suggestPlan(it), set: false }; }

// ---------------------------------------------------------------- worth (Saint's floor rules)
// Comps alone undersell graded cards and autos. Worth = the higher of comps and the floor:
// - graded: raw value + grading fee for that grader + shipping both ways (a $12 CGC 10 of a $6 raw card is really $6 + $17 + ship)
// - autograph: at least $100 on top of the market value
export const VALUE_DEFAULTS = { fees: { PSA: 25, CGC: 17, BGS: 25, SGC: 17, TAG: 17, ACE: 17, other: 17 }, ship: 6, autoMin: 100 };
export const isAuto = (it) => /\b(auto|autograph(ed)?|signed|psa\/dna)\b/i.test(`${it.title} ${it.variant || ""} ${it.grade || ""} ${it.grader || ""}`) || /authentic/i.test(it.grade || "");
export function worthOf(it, v = VALUE_DEFAULTS) {
  const comp = n(it.comp_market ?? it.market);
  if (comp != null && /^(set by you|you typed it)$/i.test(it.market_src || "")) return { worth: comp, comp, floor: null, lifted: false, why: "" };   // their own number stands as typed
  const fees = { ...VALUE_DEFAULTS.fees, ...(v.fees || {}) }, ship = n(v.ship) ?? VALUE_DEFAULTS.ship, autoMin = n(v.autoMin) ?? VALUE_DEFAULTS.autoMin;
  const g = String(it.grader || "").toUpperCase().match(/PSA|CGC|BGS|SGC|TAG|ACE/)?.[0];
  const graded = !!(it.grader || it.grade) && it.type === "slab" && !/^CG$|FSA/i.test(it.grader || "");
  const raw = n(it.attributes?.raw_market ?? it.comps?.raw);
  const parts = [];
  let worth = comp, floor = null;
  if (graded) {
    const fee = fees[g || "other"] ?? fees.other;
    // Raw value has to match the grade: a 9-10 was a near-mint raw (and beat the NM copies that did not 10);
    // 7-8.5 is a lightly played raw; 5-6.5 a played one; under 5 the raw is worth little, so the floor is just the grading cost.
    const gn = parseFloat(String(it.grade || "").match(/\d+(\.\d+)?/)?.[0]);
    const rawMult = !Number.isFinite(gn) || gn >= 9 ? 1 : gn >= 7 ? 0.6 : gn >= 5 ? 0.35 : 0;
    floor = (raw ?? 0) * rawMult + fee + ship;
    if (worth == null || floor > worth) { worth = floor; parts.push(`${raw != null && rawMult ? "raw $" + +(raw * rawMult).toFixed(2) + (rawMult < 1 ? " (grade-matched)" : " NM") + " + " : ""}${g || "grading"} $${fee} + ship $${ship}`); }
  }
  if (isAuto(it) && it.attributes?.auto_in_comps !== true) {
    const base = comp ?? 0;
    if (worth == null || worth < base + autoMin) worth = base + autoMin;
    parts.push(`auto +$${autoMin}`);
  }
  const lifted = worth != null && (comp == null || worth > comp + 0.005);
  return { worth: worth == null ? null : +worth.toFixed(2), comp, floor, lifted, why: lifted ? parts.join(" · ") : "" };
}

// ---------------------------------------------------------------- several things in one spot
// A pick is one item ({ id, tier, units }) or a combined slot: parts = [{ id, n }], n of each item per spot, units = how many such spots.
export const partsOf = (p) => (p.parts?.length ? p.parts : [{ id: p.id, n: 1 }]);
export const usedIds = (picks) => new Set((picks || []).flatMap((p) => partsOf(p).map((x) => x.id)));
// Cost and value of ONE spot, and how many spots the stock allows. null when nothing in it is usable.
export function slotOf(p, byId) {
  const xs = partsOf(p).map((x) => ({ ...x, u: byId.get(x.id) })).filter((x) => x.u);
  if (!xs.length) return null;
  return { xs, unitCost: xs.reduce((a, x) => a + x.n * x.u.unitCost, 0), unitMarket: xs.reduce((a, x) => a + x.n * x.u.unitMarket, 0), max: Math.max(1, Math.min(...xs.map((x) => Math.floor(x.u.units / x.n)))) };
}
// Drop what's gone from the pool (sold, moved, not approved); a slot left with one thing is a normal pick again.
export function cleanPicks(picks, poolOk) {
  const byId = new Map(poolOk.map((u) => [u.it.id, u])), out = [];
  for (const p of picks || []) {
    const parts = partsOf(p).filter((x) => byId.has(x.id)).map((x) => ({ id: x.id, n: Math.max(1, Math.min(x.n, byId.get(x.id).units)) }));
    if (!parts.length) continue;
    const q = { id: parts[0].id, tier: p.tier, units: p.units };
    if (parts.length > 1 || parts[0].n > 1) q.parts = parts;
    if (p.pin) q.pin = true;   // asked for by name (wheel talk): stays through re-picks
    q.units = Math.max(1, Math.min(q.units, slotOf(q, byId).max));
    out.push(q);
  }
  return out;
}
// A box that's opened up goes out one pack at a time, so nobody watching (or packing) should read "booster box".
export function packName(title) {
  const t = String(title || "Item").replace(/\s*[([]?\b\d+\s*(ct|count|packs?)\b[)\]]?/gi, "").trim() || "Booster box";
  if (/\bpacks?$/i.test(t)) return t;
  if (/\bbooster\s+(display\s+)?(box(es)?|display|bundle|case)\b/i.test(t)) return t.replace(/\bbooster\s+(display\s+)?(box(es)?|display|bundle|case)\b/i, "booster pack");
  return /\bbox(es)?$/i.test(t) && !/trainer box(es)?$/i.test(t) ? t.replace(/\bbox(es)?$/i, "pack") : `${t} pack`;
}
export const unitTitle = (it, title = it.title) => (unitsOf(it).broken ? packName(title) : title || "Item");
export function slotTitle(xs) {
  const names = xs.map(({ it, n: k }) => `${unitTitle(it)}${k > 1 ? ` ×${k}` : ""}`);
  return `${names.slice(0, 3).join(" + ")}${names.length > 3 ? ` + ${names.length - 3} more` : ""}`;
}

export const tierOf = (m, cfg) => (m >= cfg.highMin ? "high" : m < cfg.lowMax ? "low" : "mid");

// Everything the wheel may use: in hand, ours (no owner), not already reserved by another open show.
export function pool(items, shows, cfg, { excludeShowId = null } = {}) {
  const reserved = new Map();
  for (const s of shows || []) if (s.status !== "done" && s.id !== excludeShowId) for (const si of s.show_items || []) reserved.set(si.item_id, s.name);
  const ok = [], missing = [], held = [], boxesNoCount = [], onHold = [], kept = { hold: 0, grade: 0 };
  for (const it of items) {
    if (it.owner || it.status !== "in_hand") continue;
    const pl = planOf(it).plan; if (pl !== "wheel") { kept[pl] = (kept[pl] || 0) + 1; if (["hold", "grade", "sell"].includes(pl) && !needsOk(it) && !reserved.has(it.id)) { const u = unitsOf(it); if (u.unitCost != null && u.unitMarket != null) onHold.push({ it, ...u, tier: tierOf(u.unitMarket, cfg), plan: pl }); } continue; }   // onHold: the seller can still choose one by hand; a set waiting for approval never shows up
    if (reserved.has(it.id)) { held.push({ it, show: reserved.get(it.id) }); continue; }
    if (isBox(it) && !packsPerBox(it)) boxesNoCount.push(it);
    const u = unitsOf(it);
    if (u.unitCost == null || u.unitMarket == null) { missing.push(it); continue; }
    ok.push({ it, ...u, tier: tierOf(u.unitMarket, cfg) });
  }
  return { ok, missing, held, boxesNoCount, onHold, kept };
}

// Auto-pick: chase = highest market (the hook), mid and low = cheapest cost first (keeps the wheel profitable).
// picks: [{ id, tier, units }]; an item can give several units (packs from a box, qty > 1).
// keep = slots the seller combined by hand: they stay, take their spots first, and their items aren't picked again.
export function autoPick(poolOk, cfg, keep = []) {
  const want = wantOf(cfg), used = usedIds(keep);
  for (const k of keep) want[k.tier] = Math.max(0, want[k.tier] - k.units);
  const order = {
    high: (a, b) => b.unitMarket - a.unitMarket,
    mid: (a, b) => a.unitCost - b.unitCost || b.unitMarket - a.unitMarket,
    low: (a, b) => a.unitCost - b.unitCost || b.unitMarket - a.unitMarket,
  };
  const picks = keep.map((k) => ({ ...k }));
  for (const [t] of TIERS) {
    let need = want[t];
    for (const u of poolOk.filter((x) => x.tier === t && !used.has(x.it.id)).sort(order[t])) {
      if (need <= 0) break;
      const take = Math.min(u.units, need);
      picks.push({ id: u.it.id, tier: t, units: take }); need -= take;
    }
  }
  return picks;
}

export function wantOf(cfg) {
  const high = Math.max(0, cfg.high | 0), mid = Math.max(0, cfg.mid | 0), binder = Math.max(0, cfg.binders | 0);
  return { high, binder, mid, low: Math.max(0, (cfg.spots | 0) - high - mid - binder) };
}
export const want = wantOf;

// The numbers for one wheel. fees: { fee_pct, proc_pct, proc_fixed } from the store's settings.
export function analyze(picks, poolOk, cfg, fees) {
  const byId = new Map(poolOk.map((u) => [u.it.id, u]));
  const W = want(cfg);
  const have = { high: 0, mid: 0, low: 0 }, cost = { high: 0, mid: 0, low: 0 }, mkt = { high: 0, mid: 0, low: 0 };
  for (const p of picks) {
    const u = slotOf(p, byId); if (!u) continue;
    have[p.tier] += p.units; cost[p.tier] += p.units * u.unitCost; mkt[p.tier] += p.units * u.unitMarket;
  }
  const gaps = [];
  const gapCost = { high: cfg.gapHighCost, mid: cfg.gapMidCost, low: cfg.gapLowCost };
  const gapMkt = { high: cfg.gapHighMkt, mid: cfg.gapMidMkt, low: cfg.gapLowMkt };
  let gCost = 0, gMkt = 0, open = Math.max(0, (cfg.spots | 0) - W.binder - have.high - have.mid - have.low);   // spots with nothing in them yet: extra mids already fill low spots
  for (const [t] of TIERS) {
    const g = Math.min(open, Math.max(0, W[t] - have[t])); open -= g;
    if (!g) continue;
    gCost += g * gapCost[t]; gMkt += g * gapMkt[t];
    gaps.push({ tier: t, count: g, cost: g * gapCost[t] });
  }
  // Binders are made, not pulled from inventory: each fills a spot at its own value and cost.
  have.binder = W.binder; cost.binder = W.binder * (n(cfg.binderCost) || 0); mkt.binder = W.binder * (n(cfg.binderValue) || 0);
  const pickedCost = cost.high + cost.mid + cost.low + cost.binder, pickedMkt = mkt.high + mkt.mid + mkt.low + mkt.binder;
  const N = Math.max(1, cfg.spots | 0), P = n(cfg.price) || 0;
  const r = ((n(fees?.fee_pct) ?? 8) + (n(fees?.proc_pct) ?? 2.9)) / 100, fixed = n(fees?.proc_fixed) ?? 0.3;
  const supplies = (n(cfg.supplies) || 0) * N;
  const extra = Math.max(0, n(cfg.extra) || 0), totalCost = pickedCost + gCost + supplies + extra;
  const gross = N * P, feeAmt = gross * r + N * fixed;
  const net = gross - feeAmt - totalCost;
  const breakeven = ((totalCost) / N + fixed) / (1 - r);
  const m = n(cfg.marginTarget);
  const priceForMargin = m != null && 1 - r - m > 0 ? ((totalCost) / N + fixed) / (1 - r - m) : null;
  const totalMkt = pickedMkt + gMkt;
  return {
    want: W, have, cost, mkt, gaps, gapCost: gCost, gapMkt: gMkt,
    pickedCost, pickedMkt, supplies, totalCost, totalMkt, gross, fees: feeAmt, feeRate: r, net,
    roi: totalCost ? net / totalCost : null, margin: gross ? net / gross : null,
    breakeven, priceForMargin, evSpot: totalMkt / N, evRatio: P ? totalMkt / N / P : null, costSpot: totalCost / N,
  };
}

// Plain-language "what to add" lines for the gaps.
export function gapAdvice(a, cfg) {
  const out = [];
  for (const g of a.gaps) {
    if (g.tier === "low") {
      const boxes = Math.ceil(g.count / 36);
      out.push({ tier: "low", text: `Add ${g.count} cheap raw${g.count > 1 ? "s" : ""} or pack${g.count > 1 ? "s" : ""} at ~$${Number(cfg.gapLowCost || 0).toFixed(2)} each`, alt: `or break down ${boxes} more booster box${boxes > 1 ? "es" : ""} (~${boxes * 36} packs)`, cost: g.cost });
    } else if (g.tier === "mid") out.push({ tier: "mid", text: `Add ${g.count} low slab${g.count > 1 ? "s" : ""} or binders at ~$${cfg.gapMidCost} each`, cost: g.cost });
    else out.push({ tier: "high", text: `Add ${g.count} chase item${g.count > 1 ? "s" : ""} (~$${cfg.gapHighCost} cost)`, cost: g.cost });
  }
  return out;
}

// Same recipe at another size: chase count stays, mid scales with spots.
// What a finished wheel has recorded so far, plus one more part of it. Each part has an id, so the same part is never counted twice, and another device's part is never lost.
export function addDone(a, b) {
  if (b?.parts) return b.parts.reduce(addDone, a || null);
  if (!b || (!b.id && !(b.took > 0) && !Object.keys(b.fees || {}).length)) return a || null;
  if (!b.id) return a && a.took >= b.took ? a : { ...a, ...b };   // saved by an older version: that was the whole total
  const have = a?.ids || []; if (have.includes(b.id)) return a;
  const fees = { ...(a?.fees || {}) }; for (const [k, v] of Object.entries(b.fees || {})) fees[k] = +((fees[k] || 0) + v).toFixed(2);
  return { took: +((a?.took || 0) + (b.took || 0)).toFixed(2), fees, todo: b.todo || {}, owed: b.owed || 0, ids: [...have, b.id] };
}
export function scaled(cfg, spots) {
  const ratio = cfg.spots ? cfg.mid / cfg.spots : 0;
  return { ...cfg, spots, mid: Math.max(0, Math.round(ratio * spots)), extra: cfg.spots && n(cfg.extra) > 0 ? Math.round(n(cfg.extra) * spots / cfg.spots) : 0 };   // more spots = more hours of ads
}

// ---------------------------------------------------------------- CSV
export function csvCell(v) {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function parseCsvHeader(text) {
  const line = String(text).replace(/^﻿/, "").split(/\r?\n/).find((l) => l.trim());
  if (!line) return [];
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ",") { out.push(cur.trim()); cur = ""; } else cur += c;
  }
  out.push(cur.trim());
  return out.filter((h, i) => h || i < out.length - 1);
}
// Fill whatever columns Whatnot's own template has, matched by name. Unknown columns stay blank.
export function fieldFor(header) {
  const h = header.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (/^sub ?category/.test(h)) return "subcategory";
  if (/^category/.test(h)) return "category";
  if (/^title|product name|^name$/.test(h)) return "title";
  if (/^description/.test(h)) return "description";
  if (/^quantity|^qty/.test(h)) return "quantity";
  if (/^type|listing type|format/.test(h)) return "type";
  if (/^price|starting|start bid|buy it now/.test(h)) return "price";
  if (/shipping profile|^shipping/.test(h)) return "shipping";
  if (/^condition/.test(h)) return "condition";
  if (/^sku/.test(h)) return "sku";
  if (/cost/.test(h)) return "cost";
  if (/image url ?1$|^image url$|^image ?1$|^image$|^photo/.test(h)) return "image";
  if (/offerable|accept offers/.test(h)) return "offerable";
  if (/hazmat|dangerous/.test(h)) return "hazmat";
  return null;
}
export function buildCsv(header, rows) {
  const map = header.map(fieldFor);
  return [header.map(csvCell).join(","), ...rows.map((r) => map.map((f) => csvCell(f ? r[f] : "")).join(","))].join("\r\n") + "\r\n";
}

// A finished wheel: what it took in and what it cost to run, spread over the prizes that went out by what they're worth. Adds up to the cent.
// rows: [{ id, qty, gone, u: unitsOf(item) }] -> [{ id, gone, price, fees, all, left, loose }]; left = how many stay in stock, loose = packs left from an opened box.
export function settle(rows, taken, fees) {
  const out = rows.map((r) => ({ ...r, gone: Math.max(0, Math.min(r.u.units, Math.round(n(r.gone) || 0))) })).filter((r) => r.gone > 0);
  const w = out.map((r) => r.gone * (n(r.u.unitMarket) || n(r.u.unitCost) || 0.01)), sum = w.reduce((a, b) => a + b, 0);
  const share = (total) => { const c = Math.round((n(total) || 0) * 100), x = w.map((v) => (c * v) / sum), f = x.map(Math.floor); let left = c - f.reduce((a, b) => a + b, 0);
    for (const i of x.map((v, i) => [v - f[i], i]).sort((a, b) => b[0] - a[0]).map((v) => v[1])) if (left > 0) { f[i]++; left--; } return f.map((v) => v / 100); };
  const P = share(taken), F = share(fees);
  return out.map((r, i) => { const qty = Math.max(1, r.qty || 1), used = r.u.broken ? Math.ceil(r.gone / r.u.ppb) : r.gone, left = Math.max(0, qty - used);
    return { id: r.id, gone: r.gone, price: P[i], fees: F[i], all: left === 0, left, loose: r.u.broken ? used * r.u.ppb - r.gone : 0 }; });
}
