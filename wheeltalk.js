// Wheel talk: turns a spoken or typed sentence into changes to the wheel. Runs on the phone: no AI, no scans used.
// wheelTalk(text, { items, shows, wheel }) -> null (not about the wheel) or
//   { text, wheel?, list?, choose?: { ids, tier }, unhold?: { ids, tier, n }, commit?: true }
// Pure: it returns a new wheel ({ cfg, picks, combos, out, fees }) and never touches the one passed in.
import * as W from "./wheel.js";
import { matchItems, short } from "./ask.js";

const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
// "two hundred fifty spots" -> "250 spots". "one piece" and "one spot" stay words (a game, and "in one spot").
export function digits(s) {
  const w = s.split(" "), out = [];
  for (let i = 0; i < w.length; i++) {
    const at = (k) => w[k]?.replace(/[^a-z]/g, "");
    const small = (k) => { const a = at(k); if (a in TENS) { const b = ONES[at(k + 1)]; return b > 0 && b < 10 ? [TENS[a] + b, 2] : [TENS[a], 1]; } return a in ONES ? [ONES[a], 1] : null; };
    if (at(i) === "one" && /^(piece|spot|slot|prize)/.test(w[i + 1] || "")) { out.push(w[i]); continue; }
    // "two fifty spots" = 250
    { const h = ONES[at(i)], t = h > 0 && h < 10 && at(i + 1) in TENS ? small(i + 1) : null; if (t && /^(spots?|slots?|spins?)\b/.test(w[i + 1 + t[1]] || "")) { out.push(h * 100 + t[0]); i += t[1]; continue; } }
    let r = small(i), n = 0, used = 0;
    if (at(i) === "a" && at(i + 1) === "hundred") { n = 100; used = 2; } else if (r) { [n, used] = r; if (at(i + used) === "hundred") { n *= 100; used++; } }
    if (!used) { out.push(w[i].replace(/^(six|seven|eight|nine|ten)e?s(?=[,.;]?$)/, (_, a) => `${ONES[a]}s`)); continue; }
    if (n >= 100) { let k = i + used; if (at(k) === "and" && small(k + 1)) k++; const t = small(k); if (t) { n += t[0]; used = k - i + t[1]; } }
    out.push(n + (w[i + used - 1].match(/[,.;]$/)?.[0] || "")); i += used - 1;
  }
  return out.join(" ");
}
const m$ = (v) => (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: v % 1 ? 2 : 0, minimumFractionDigits: v % 1 ? 2 : 0 });
const s$ = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const TIERW = "chase|main prize|top prize|grand prize|big hit|big prize|high|mid|middle|low|floor|filler";
const tierFor = (w) => (/^(mid|middle)/.test(w) ? "mid" : /^(low|floor|filler)/.test(w) ? "low" : "high");
const TN = { high: "main prize", mid: "mid", low: "low" };
const VERB = /^(?:(?:please|can you|could you|go ahead and|also|i want(?: to)?|i'?d like(?: to)?|let'?s|just|and|then)\s+)*(?:(?:add|put|throw|use|include|toss|stick|drop in|get|give me|make|want|have|do|set)\b\s*)?(?:in\s+)?/;
const TAIL = /\s*\b(?:in|into|to|on|for|from|out of|off)(?:\s+(?:it|there|this|that|here|(?:the |my |this |that )?wheel))?$/;
const NEG = /^(?:no|without|exclude|skip|leave out|remove|take out|take off|take|drop|pull|get rid of|kick out|lose|don'?t (?:use|include|put|want|add)|do not (?:use|include|put|want|add)|not)\b/;

// Is this sentence about building a wheel? (Used by Ask, where "wheel pile" questions must keep working.)
export const isWheelTalk = (q) => { const s = digits(String(q || "").toLowerCase());
  return !/\bpile\b/.test(s) && (/\b(build|make|set ?up|start|create|new|put together|plan|run)\b[^?]*\bwheel\b/.test(s) || /\b\d{2,4}[- ]?(spots?|slots?|spins?)\b/.test(s)); };

const copy = (w) => ({ ...w, cfg: { ...w.cfg }, picks: w.picks ? w.picks.map((p) => ({ ...p })) : null, combos: (w.combos || []).map((p) => ({ ...p })), out: [...(w.out || [])] });
export const outPool = (ok, wheel) => { const o = new Set(wheel.out || []); return o.size ? ok.filter((u) => !o.has(u.it.id)) : ok; };
export const keepers = (picks) => (picks || []).filter((p) => p.parts || p.pin);
export function fill(w, ok) { w.combos = W.cleanPicks(w.picks ? keepers(w.picks) : w.combos, ok);
  const at = (t) => w.combos.filter((x) => x.tier === t).reduce((s, x) => s + x.units, 0);   // a mid count raised for asked-for items gives way so the wheel never overfills
  w.cfg.mid = Math.max(at("mid"), Math.min(w.cfg.mid, w.cfg.spots - w.cfg.high - (w.cfg.binders | 0) - at("low"))); w.picks = W.autoPick(outPool(ok, w), w.cfg, w.combos); return w; }

export function summary(w, items, shows) {
  const p = W.pool(items, shows, w.cfg), by = new Map(p.ok.map((u) => [u.it.id, u])), a = W.analyze(w.picks || [], p.ok, w.cfg, w.fees);
  const top = (w.picks || []).filter((x) => x.tier === "high").map((x) => W.slotTitle(W.slotOf(x, by).xs.map((y) => ({ it: { title: y.u.broken ? W.packName(short(y.u.it.title)) : short(y.u.it.title) }, n: y.n }))));
  const need = a.gaps.reduce((s, g) => s + g.count, 0), prizes = (w.picks || []).reduce((s, x) => s + x.units, 0) + (w.cfg.binders | 0), over = prizes - w.cfg.spots;
  return `${s$(w.cfg.spots, "spot")} at ${m$(w.cfg.price)}.${top.length ? ` Main prize: ${top.slice(0, 3).join(", ")}${top.length > 3 ? ` + ${top.length - 3} more` : ""}.` : " No main prize yet."} Estimated ${a.net >= 0 ? "profit" : "loss"} ${m$(Math.round(Math.abs(a.net)))}.${over > 0 ? ` That's ${prizes} prizes for ${w.cfg.spots} spots: take ${over} out or add spots.` : need ? ` ${s$(need, "spot")} still to fill (${a.gaps.map((g) => `${g.count} ${TN[g.tier]}`).join(", ")}).` : " Every spot is filled."}`;
}

// "the mew" with seven Mews: the ones called exactly that, and copies of the same card count as one choice.
function narrow(us, nm) {
  const flat = (t) => String(t || "").toLowerCase().replace(/\s*\(.*?\)/g, "").replace(/[^a-z0-9.]+/g, " ").trim(), ex = us.filter((u) => flat((u.it || u).title) === flat(nm)), l = ex.length ? ex : us;
  const key = (u) => { const i = u.it || u; return [flat(i.title), i.card_number ?? i.number, i.set_name, i.grader, i.grade].join("|"); };
  return new Set(l.map(key)).size === 1 ? l.slice(0, 1) : l;
}

// Why something that was asked for can't go in: said plainly, and "on hold" gets a button to use it anyway.
function blocked(its, shows, tier, n, many = true) {
  const held = new Map((shows || []).filter((s) => s.status !== "done").flatMap((s) => (s.show_items || []).map((x) => [x.item_id, s.name])));
  const it = its[0], nm = its.length > 1 ? `Those ${its.length}` : short(it.title), are = its.length > 1 ? "are" : "is";
  if (its.every((i) => i.status !== "in_hand")) return { text: `${nm} ${are} not in hand yet (${String(it.status).replace("_", " ")}).` };
  if (its.every((i) => held.has(i.id))) return { text: `${nm} ${are} already in ${held.get(it.id)}.` };
  if (its.every((i) => W.needsOk(i))) return { text: `${nm} ${are} part of a sequential set. Approve the set first, then it can go in a wheel.` };
  const free = its.filter((i) => i.status === "in_hand" && !held.has(i.id) && !W.needsOk(i)), kept = free.filter((i) => W.planOf(i).plan !== "wheel");
  if (kept.length) { const pl = W.PLANS.find(([k]) => k === W.planOf(kept[0]).plan)[1], few = n ? kept.slice(0, n) : kept;
    if (!many && kept.length > 1) return { text: `${kept.length} match and all are set to ${pl}. Tap the one you want in the wheel.`, choose: { ids: kept.sort((a, b) => (b.market || 0) - (a.market || 0)).slice(0, 12).map((i) => i.id), tier, hold: true } };
    return { text: `${kept.length > 1 ? `Those ${kept.length} are` : `${short(kept[0].title)} is`} set to ${pl}, so I left ${kept.length > 1 ? "them" : "it"} out.`, unhold: { ids: few.map((i) => i.id), tier } }; }
  return { text: `${nm} ${its.length > 1 ? "have" : "has"} no cost or no price saved, so I can't count ${its.length > 1 ? "them" : "it"}. Add both on the item's page.` };
}

// Put units of the matched items in as pinned picks. n = how many units (null = one item, or all when many were meant).
function add(w, ctx, its, tier, n, many, nm = "") {
  const p = W.pool(ctx.items, ctx.shows, w.cfg), by = new Map(p.ok.map((u) => [u.it.id, u])), pinned = W.usedIds(keepers(w.picks || w.combos));
  let us = its.map((i) => by.get(i.id)).filter(Boolean);
  if (!us.length) return { bad: blocked(many || n ? its : narrow(its, nm), ctx.shows, tier, n, many) };
  if (!many && !n) us = narrow(us, nm);
  const ask = us.length; us = us.filter((u) => !pinned.has(u.it.id) || (its.length === 1 && tier));
  if (!us.length) return { said: `${ask > 1 ? "Those are" : `${short(its[0].title)} is`} already in.` };
  if (us.length > 1 && !many && !n) return { choose: { ids: us.sort((a, b) => b.unitMarket - a.unitMarket).slice(0, 12).map((u) => u.it.id), tier }, said: `${us.length} match. Which one?` };
  us.sort(tier === "high" ? (a, b) => b.unitMarket - a.unitMarket : (a, b) => a.unitCost - b.unitCost || b.unitMarket - a.unitMarket);
  let left = n || (many ? Infinity : 1), room = w.cfg.spots, got = 0; const ids = new Set(us.map((u) => u.it.id)), names = [],
    pins = keepers(w.picks || w.combos).flatMap((x) => { if (!x.parts) return ids.has(x.id) ? [] : [x]; const left = x.parts.filter((y) => !ids.has(y.id)); if (left.length === x.parts.length) return [x];   // it leaves the shared spot it was in
      return left.length > 1 ? [{ ...x, id: left[0].id, parts: left }] : left.length ? [{ id: left[0].id, tier: x.tier, units: Math.max(1, x.units * left[0].n), pin: true }] : []; });
  room -= pins.reduce((s, x) => s + x.units, 0) + (w.cfg.binders | 0);
  if (tier !== "high") room -= Math.max(0, w.cfg.high - pins.filter((x) => x.tier === "high").reduce((s, x) => s + x.units, 0));   // a big pile never pushes out the main prize
  for (const u of us) { const k = Math.min(left, u.units, room); if (k <= 0) break; pins.push({ id: u.it.id, tier: tier || u.tier, units: k, pin: true }); left -= k; room -= k; got += k; names.push(u.broken ? W.packName(short(u.it.title)) : short(u.it.title)); }
  w.out = w.out.filter((id) => !ids.has(id));
  if (!got) return { said: "The wheel has no room for that. Say more spots, or take something out first." };
  for (const t of ["high", "mid"]) w.cfg[t] = Math.max(w.cfg[t], pins.filter((x) => x.tier === t).reduce((s, x) => s + x.units, 0));
  w.picks = null; w.combos = pins;
  return { did: `Added ${names.length === 1 ? `${names[0]}${got > 1 ? ` ×${got}` : ""}` : s$(got, "item")}${tier ? ` as ${tier === "high" && got === 1 ? "the " : ""}${TN[tier]}` : ""}.${n && got < n ? ` Only ${got} of ${n} are free for a wheel.` : ""}`, ids: names.length ? pins.slice(-names.length).map((x) => x.id) : [] };
}

export function wheelTalk(text, ctx) {
  const { items, shows = [] } = ctx, mine = items.filter((i) => !i.owner && !["sold", "gone"].includes(i.status));
  let s = digits(String(text || "").toLowerCase().replace(/[’‘]/g, "'").replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "").replace(/^(hey |ok |okay )?vault,? /, ""))
    .replace(/(\d+(?:\.\d+)?) ?(dollars?|bucks?)\b/g, "$$$1").replace(/\b(\d+) ?percent\b/g, "$1%");
  if (!s) return null;
  const w = copy(ctx.wheel), done = [], notes = [], asks = [];   // asks: questions back to the seller, said last
  let changed = false, extra = {}, restRaw = false;   // "the rest is raw cards": nothing else left to find
  const pl = () => W.pool(items, shows, w.cfg);
  const end = () => { if (changed) { fill(w, pl().ok); if (restRaw) for (const t of ["high", "mid"]) w.cfg[t] = (w.picks || []).filter((x) => x.tier === t).reduce((k, x) => k + x.units, 0); return { text: [...done, ...notes, summary(w, items, shows), ...asks].join(" "), wheel: w, ...extra }; } return notes.length || asks.length ? { text: [...notes, ...asks].join(" "), ...extra } : null; };

  // ---- questions about the wheel as it is now
  if (/^(how|what|what's|whats|which|am i|is |are |do i|show|where|who|when|find|list)\b/.test(s)) {
    if (/\bpile\b/.test(s)) return null;
    const cur = copy(ctx.wheel); if (!cur.picks) fill(cur, pl().ok);
    const a = W.analyze(cur.picks, pl().ok, cur.cfg, cur.fees), by = new Map(pl().ok.map((u) => [u.it.id, u]));
    if (/\b(charge|price it|break ?even)\b/.test(s)) { const p30 = W.analyze(cur.picks, pl().ok, { ...cur.cfg, marginTarget: 0.3 }, cur.fees).priceForMargin;
      return { text: `You break even at about ${m$(+a.breakeven.toFixed(2))} a spot. For a 30% margin, charge about ${m$(Math.ceil(p30))}.` }; }
    if (/\b(still need|need to (buy|get|fill|add)|short|missing|left to fill|empty)\b/.test(s)) { const g = W.gapAdvice(a, cur.cfg); return { text: g.length ? g.map((x) => `${x.text} (about ${m$(Math.round(x.cost))}).`).join(" ") : "Nothing. Every spot is filled." }; }
    if (/\b(in it|in the wheel|in this wheel|in my wheel|on it|the wheel)\b|\b(main prize|chase)\b/.test(s)) { const only = /\b(main prize|chase)\b/.test(s), ps = cur.picks.filter((x) => !only || x.tier === "high");
      return { text: summary(cur, items, shows), list: ps.flatMap((x) => W.partsOf(x).map((y) => by.get(y.id)?.it)).filter(Boolean).slice(0, 40) }; }
    if (/^(how much|what|what's|whats|am i|how)\b.*\b(profit|make|making|losing|margin|cost me|spend|spending)\b/.test(s) && !/\b(sold|collection|month|year|week)\b/.test(s)) return { text: `${summary(cur, items, shows)} You spend about ${m$(Math.round(a.totalCost))} and take in about ${m$(Math.round(a.gross - a.fees))} after fees.` };
    return null;
  }
  if (/^(ok(ay)? )?(commit|lock (it|that|this|the wheel) in|lock it|save (it|this|that|the wheel)|finali[sz]e|that'?s it|looks good|i'?m done|done|make the pick list)( (it|the wheel|this wheel))?$/.test(s)) return { text: "Name it, then tap Commit. That holds these items for the show.", commit: true };
  if (/^(start over|start again|reset( it| the wheel)?|clear( it| the wheel)?|from scratch|empty it)$/.test(s)) { w.picks = null; w.combos = []; w.out = []; changed = true; done.push("Started over."); return end(); }

  // ---- several things in one spot (only ever because the seller said so)
  const tog = s.match(/^(.*?)\s*\b(?:(?:all )?(?:in|into|as|on) (?:the same|one|1|a single) (?:spot|slot|prize)|together)\b(.*)$/);
  if (tog && /\b(and|with|plus|,)\b|,/.test(tog[1])) {
    const names = tog[1].replace(VERB, "").split(/\s*,\s*(?:and )?|\s+and\s+|\s+with\s+|\s+plus\s+/).filter(Boolean), ok = pl().ok, by = new Map(ok.map((u) => [u.it.id, u])), got = [];
    for (const nm of names) { const c = nm.match(/^(\d+) (?!spots?)(.+)$/), hit = matchItems(c ? c[2] : nm, mine), inn = narrow(hit.filter((i) => by.has(i.id) && !got.some((g) => g.id === i.id)), nm.replace(/^(the|my|a|an) /, ""));
      if (!hit.length) return { text: `I found no match for "${nm}".` };
      if (!inn.length) return blocked(hit, shows, "high");
      if (inn.length > 1 && !c && !/\b(best|top|any)\b/.test(nm)) return { text: `${inn.length} match "${nm}". Say the grade or set too, or use + on a spot in the wheel.`, list: inn.slice(0, 12) };
      got.push({ id: inn[0].id, n: c ? Math.min(+c[1], by.get(inn[0].id).units) : 1 }); }
    if (got.length > 1) { const ids = new Set(got.map((g) => g.id)), v = got.reduce((t, g) => t + g.n * by.get(g.id).unitMarket, 0), tm = (tog[2] || "").match(new RegExp(`\\b(${TIERW})\\b`)), tier = tm ? tierFor(tm[1]) : W.tierOf(v, w.cfg);
      w.combos = [...keepers(w.picks || w.combos).filter((x) => !W.partsOf(x).some((y) => ids.has(y.id))), { id: got[0].id, tier, units: 1, parts: got }]; w.picks = null; w.out = w.out.filter((x) => !ids.has(x));
      if (tier !== "low") w.cfg[tier] = Math.max(w.cfg[tier], w.combos.filter((x) => x.tier === tier).reduce((t, x) => t + x.units, 0));
      changed = true; done.push(`${got.length} items in one spot: ${got.map((g) => short(by.get(g.id).it.title)).join(" + ")}.`); return end(); }
  }

  // ---- settings, pulled out wherever they are in the sentence
  let hadSetting = false; const take = (re, f) => { s = s.replace(re, (...m) => { const r = f(...m); if (r === false) return m[0]; hadSetting = changed = true; return " , "; }); };
  const fresh = /\b(build|set ?up|start|create|new|another|put together|plan)\b[^,]*\bwheel\b/.test(s) || /\bmake (me )?(a|an|another)\b[^,]*\bwheel\b/.test(s);
  if (fresh) { w.picks = null; w.combos = []; w.out = []; w.cfg.extra = 0; changed = true; }
  // What the whole show costs on top: "30 an hour for ads for 8 hours", "ads are 250", "20 for shipping the binder". Ads replace what was there, shipping adds to it.
  const PRE = "\\b(?:(?:i|we|ima|i'?m|i'?ll|gonna|going to|will|be|do|doing|spend|spending|pay|paying|put|putting|in|toss|tossing|throw|run|running|add|plus|another|about|like|and) )*", AMT = "\\$?(\\d+(?:\\.\\d+)?)", ADS = "(?:the )?(?:ads?|ad spend|advertising|promo(?:tion|ting)?s?)", SHIP = "(?:the )?(?:extra )?(?:shipping|postage)(?: (?:for |on )?(?:the |a |my )?(?:signed )?(?:binders?|box(?:es)?|slabs?))?", OVER = "(?=$|\\s*,|\\s+and\\b)";
  const later = [], had = w.cfg.extra, plus = (n, more) => later.push(() => set(n, more)), set = (n, more) => { w.cfg.extra = Math.round(((more ? Number(w.cfg.extra) || 0 : 0) + n) * 100) / 100; done.push(`Ads and extra shipping: ${m$(w.cfg.extra)}.`); };
  if (/\b(ads?|advertising|promo)/.test(s)) take(new RegExp(`${PRE}(?:${ADS} (?:are |is |at |for )?)?${AMT} ?(?:an|a|per) (?:hour|hr)(?: (?:for|on|in|of) ${ADS})?(?: for (?:about |like )?(\\d+(?:\\.\\d+)?) (?:hours?|hrs?))?${OVER}`), (_, n, h) => { if (h) plus(n * h); else asks.push(`How many hours is the show? Say "ads ${n} an hour for 8 hours".`); });
  take(new RegExp(`${PRE}${AMT} (?:for|on|in|of|to) ${ADS}${OVER}`), (all, n) => plus(+n, /\b(add|plus|another)\b/.test(all)));
  take(new RegExp(`\\b${ADS} (?:are|is|cost|costs|will be|at|about) (?:about )?${AMT}${OVER}`), (_, n) => plus(+n));
  take(new RegExp(`${PRE}${AMT} (?:for|on|in|to) ${SHIP}${OVER}`), (_, n) => plus(+n, true));
  take(new RegExp(`\\b${SHIP} (?:is|are|cost|costs|will be|at) (?:about )?${AMT}${OVER}`), (_, n) => plus(+n, true));
  take(/\b(?:no|without) (?:ads?|advertising)\b/, () => plus(0));
  // "the rest is raw cards at 10 cents", "bulk costs 10 cents each"
  take(/(\b\d+ )?\b(?:(?:and )?(?:the )?rest (?:is |are |of it is )?(?:all )?)?(?:my |the )?(?:raws?|raw cards?|bulk(?: cards?)?|fillers?)(?: is| are)? (?:at|cost|costs|for|about) (?:about )?(\d+(?:\.\d+)?) ?(?:cents?|¢)(?: (?:each|a card|per card|apiece|a piece))?(?=$|\s*,|\s+and\b)/, (all, count, n) => { if (count) return false; restRaw ||= /\brest\b/.test(all); w.cfg.gapLowCost = +n / 100; done.push(`Raw cards that fill the rest count as ${m$(w.cfg.gapLowCost)} each.`); });
  take(/\b(?:and |with |fill )?(?:the )?rest (?:(?:is|are|of it is|with|as|in) )?(?:all |just )?(?:my |the )?(?:raws?|raw (?:singles|cards?)|bulk(?: cards?)?|fillers?)(?=$|\s*,|\s+and\b)/, () => { restRaw = true; done.push("Raw cards fill the rest."); });
  // "add 50 spots", "take off 20 spots", "remove 5 mids", "$5 cheaper": change what's there. A brand new wheel has nothing to change, so there the number is the number.
  const UP = "(?:add|another|extra|plus)", DOWN = "(?:take (?:off|out|away)|remove|drop|cut|lose|minus|subtract|get rid of)", CH = "(?:chase (?:cards?|items?|prizes?|slabs?|spots?)|chases?|(?:main|top|grand) prize (?:cards?|slabs?)|(?:main|top|grand) prizes?|big (?:hits?|prizes?))", MI = "(?:mid(?:dle)?[- ]?(?:tier )?(?:tiers?|cards?|items?|prizes?|slabs?|spots?)|mids?|middles?)", SP = "(?:spots?|slots?|spins?)";
  const setsSpots = new RegExp(`\\b\\d{2,4}[- ]?${SP}\\b`).test(s.replace(new RegExp(`\\b(?:${UP}|${DOWN})\\s+\\d+[- ]?${SP}\\b|\\b\\d+ (?:more|extra|additional|fewer|less) ${SP}\\b`), ""));
  if (!fresh && !setsSpots) {
    const by = (words, f) => { take(new RegExp(`\\b${UP}\\s+(\\d+) (?:more |extra |additional )?${words}(?=$|\\s|,)|\\b(\\d+) (?:more|extra|additional) ${words}(?=$|\\s|,)`), (_, x, y) => f(+(x || y)));
      take(new RegExp(`\\b${DOWN}\\s+(\\d+) (?:of the )?${words}(?=$|\\s|,)|\\b(\\d+) (?:fewer|less) ${words}(?=$|\\s|,)`), (_, x, y) => f(-(x || y))); };
    by(SP, (d) => { const n = w.cfg.spots + d; if (n < 2 || n > 5000) return false; Object.assign(w.cfg, W.scaled(w.cfg, n)); });
    for (const [k, words] of [["high", CH], ["mid", MI]]) by(words, (d) => { const n = Math.max(0, w.cfg[k] + d);
      if (d < 0) { let over = keepers(w.picks || w.combos).filter((x) => x.tier === k).reduce((t, x) => t + x.units, 0) - n; if (over > 0) { const ks = keepers(w.picks || w.combos); for (let j = ks.length - 1; j >= 0 && over > 0; j--) if (ks[j].tier === k) { const c = Math.min(over, ks[j].units); over -= c; ks[j] = { ...ks[j], units: ks[j].units - c }; } w.combos = ks.filter((x) => x.units > 0); w.picks = null; } }
      w.cfg[k] = n; });
    take(/(?:\b(?:make it|go|charge|price it) )?\$(\d+(?:\.\d+)?) (more|higher|extra|cheaper|less|lower|off)\b(?! than)(?: (?:a|per|each) (?:spot|slot|spin))?/, (_, n, how) => { const v = w.cfg.price + (/more|higher|extra/.test(how) ? +n : -n); if (v <= 0) return false; w.cfg.price = v; });
    take(/\b(raise|bump|increase|lower|drop|cut|reduce) (?:it|(?:the )?price)(?: up| down)? (?:by )?\$(\d+(?:\.\d+)?)(?=$|\s|,)/, (all, how, n) => { if (!/ by /.test(all)) return false; const v = w.cfg.price + (/raise|bump|increase/.test(how) ? +n : -n); if (v <= 0) return false; w.cfg.price = v; });
  }
  take(/\b(\d{1,4})[- ]?(?:spots?|slots?|spins?)\b(?: wheel)?(?: at (\d+(?:\.\d+)?)(?=$|\s*,|\s+(?:with|and|plus)\b))?/, (_, n, at) => { if (+n < 2) return false; if (+n > 5000) return false; if (at > 0) w.cfg.price = +at; Object.assign(w.cfg, W.scaled(w.cfg, +n)); });
  take(/\b(\d{1,2})% ?(?:profit|margin)?(?: margin)?/, (_, n) => { w.cfg.marginTarget = +n / 100; w.wantMargin = true; });
  take(/(\bunder |\bover |\babove |\bbelow |\bthan |\bleast |\bmost |\bbetween |\bto )?(?:\b(at|for|charge|price(?:d)?(?: (?:it|them))?(?: (?:at|to))?|make it|it's) )?\$(\d+(?:\.\d+)?)(\s*(?:a|per|each|every|\/)\s*(?:spot|slot|spin|pop|one)?|\s*(?:spots|spins))?(?=$|\s|,)/, (all, not, pre, n, post) => { if (not || (!pre && !post && s.replace(/^(ok|make it|do)\s+/, "").trim() !== all.trim())) return false; w.cfg.price = +n; });
  take(/(?:^|,)\s*\$(\d+(?:\.\d+)?)\s*(?=,|$)/, (_, n) => { w.cfg.price = +n; });
  take(/\$(\d+(?:\.\d+)?) (?=(?:surprise set |mystery |pokemon )?wheel\b)/, (_, n) => { w.cfg.price = +n; });
  take(/\b(?:at |charge |price (?:it )?(?:at )?)?(\d+(?:\.\d+)?) (?:a|per) (?:spot|slot|spin|pop)\b/, (_, n) => { w.cfg.price = +n; });
  take(/\b(?:charge|price it at|price at|price) (\d+(?:\.\d+)?)(?: each)?\b/, (_, n) => { w.cfg.price = +n; });
  if (later.length) later.forEach((f) => f()); else if (had > 0 && w.cfg.extra > 0 && w.cfg.extra !== had) done.push(`Ads and extra shipping are now ${m$(w.cfg.extra)}, to match the spots.`);   // after the spot count, which stretches what was there
  const cnt = (k) => (_, n, more) => { n = n === "no" ? 0 : +n; w.cfg[k] = more ? w.cfg[k] + n : n; };
  take(new RegExp(`\\b(\\d+|no) (more |extra )?${CH}(?=$|\\s|,)`), cnt("high"));
  take(new RegExp(`\\b(\\d+|no) (more |extra )?${MI}(?=$|\\s|,)`), cnt("mid"));
  take(/\b(?:take out|remove|drop|without|lose|get rid of|leave out|skip) (?:the |any |all )?binders?\b/, () => { w.cfg.binders = 0; });
  take(/\b(\d+|no) (more |extra )?binders?\b/, cnt("binders"));
  if (w.cfg.high + w.cfg.mid + w.cfg.binders > w.cfg.spots) w.cfg.mid = Math.max(0, w.cfg.spots - w.cfg.high - w.cfg.binders);

  const swap = s.match(/^(?:please )?(?:swap|switch|trade|replace) (?:out )?(.+?) (?:for|with) (.+)$/);
  if (swap) {
    const cur = copy(w); if (!cur.picks) fill(cur, pl().ok);
    const inW = W.usedIds(cur.picks), off = matchItems(swap[1], mine).filter((i) => inW.has(i.id)); if (!off.length) return { text: `"${swap[1]}" isn't in the wheel.` };
    if (off.length > 1) return { text: `${off.length} in the wheel match "${swap[1]}". Say the grade or set too.`, list: off.slice(0, 12) };
    const spot = cur.picks.find((x) => W.partsOf(x).some((y) => y.id === off[0].id)), hit = matchItems(swap[2], mine); if (!hit.length) return { text: `I found no match for "${swap[2]}".` };
    w.picks = cur.picks.filter((x) => x !== spot); const r = add(w, ctx, hit, spot.tier, null, false, swap[2]);
    if (r.bad) return { ...r.bad, choose: r.bad.choose && { ...r.bad.choose, off: off[0].id }, unhold: r.bad.unhold && { ...r.bad.unhold, off: off[0].id } }; if (r.choose) return { text: r.said, choose: { ...r.choose, off: off[0].id } }; if (!r.did) return { text: r.said };
    w.out.push(off[0].id); changed = true; done.push(`Swapped ${short(off[0].title)} for ${short(items.find((i) => i.id === r.ids[0]).title)}.`); return end();
  }

  // ---- what goes in and what stays out
  s = s.replace(/\b(?:build|make|set ?up|start|create|put together|plan|do|run|give)\b(?: me| us| up)?[ ,]*(?:a|an|the|my|another|one)?[ ,]*(?:new |another )?[ ,]*(?:surprise set |mystery |pokemon )?wheel\b/g, " , ").replace(/\bwheel\b(?= (?:with|at|for|,))/g, " , ")
    .replace(/\b(?:with|using|plus|including)\b/g, " , add ").replace(/\b(?:but|then|except(?: for)?)\b/g, (m) => (/except/.test(m) ? " , no " : " , "));
  let mode = fresh || hadSetting ? "add" : null;
  const TIERS = new RegExp(`\\b(?:as|for|be|is) (?:the |my )?(?:${TIERW})s?(?: prize| card| spot)?s$|\\b(?:as|for) (?:the |my )?(?:main prizes|chases|mids|lows)$`), cls = s.split(/\s*(?:[,;]|\.\s|\band\b)\s*/);
  // "the lugia and the charizard as main prizes": the tier belongs to both.
  cls.forEach((c, k) => { const m = c.match(TIERS); if (m) for (let j = k - 1; j >= 0 && cls[j] && !/^\d|\b(as|no|without)\b/.test(cls[j]) && !NEG.test(cls[j]); j--) cls[j] += " " + m[0]; });
  for (let cl of cls) {
    cl = cl.replace(/^\s*(?:(?:please|can you|could you|go ahead|also|let'?s|i want(?: you)?(?: to)?|i'?d like(?: to)?|and|then|make sure|um+|uh+|so)\b\s*)+/, "").trim();
    if (!cl || /^(it|a|an|the|me|at|for|to|of|in|on|is|be|have|has|that|this|make it|do|add|put|with|each|every|up|wheel|(the |a |my )?wheel|spots?|my (inventory|stuff)|from my (inventory|stuff)|(build|make|set ?up|start|create|plan|run|give|do|put together)( (me|us|up))?( (a|an|the|my|another))?( new)?)$/.test(cl)) continue;
    const only = cl.match(/^(?:only|just|nothing but|all)\s+(?:use\s+|add\s+|put\s+)?(.+)$/) || cl.match(/^(?:use |add |put )?(?:only|just|nothing but)\s+(.+)$/) || cl.match(/^(.+) only$/);
    const isOnly = only && /\b(only|just|nothing but)\b/.test(cl);
    const body0 = cl.replace(/^(?:add|use|put|include)\s+(?=(?:no|without)\b)/, "");
    const neg = NEG.test(body0) || /^(?:take|leave|keep|pull)\b.*\b(?:out|off)\b/.test(body0) || (mode === "out" && !/^(?:add|put|throw|use|include|toss|make|set)\b/.test(cl) && !isOnly);
    if (isOnly) {
      const nm = only[1].replace(TAIL, ""), hit = new Set(matchItems(nm, mine).map((i) => i.id)), ok = pl().ok;
      if (!ok.some((u) => hit.has(u.it.id))) { notes.push(`Nothing ready for a wheel matches "${nm}".`); continue; }
      w.out = ok.filter((u) => !hit.has(u.it.id)).map((u) => u.it.id); w.combos = keepers(w.picks || w.combos).filter((x) => W.partsOf(x).every((y) => hit.has(y.id))); w.picks = null;
      changed = true; done.push(`Using only ${nm}.`); mode = "add"; continue;
    }
    if (neg) {
      const nm = body0.replace(NEG, "").replace(/^(?:leave|keep|pull|take)\b/, "").replace(/\b(?:out|off)\b(?: of (?:it|the wheel))?/, "").replace(TAIL, "").replace(/^\s*(?:any|the|my|all)\s+/, "").trim(); if (!nm) continue;
      const cur = copy(w); if (!cur.picks) fill(cur, pl().ok);
      const one = /^the\b/.test(body0.replace(NEG, "").trim()), inW = W.usedIds(cur.picks); let hit = matchItems(nm, mine).filter((i) => pl().ok.some((u) => u.it.id === i.id));
      if (one && hit.some((i) => inW.has(i.id))) hit = hit.filter((i) => inW.has(i.id));
      if (!hit.length) { notes.push(`No ${nm} in it.`); mode = "out"; continue; }
      const ids = new Set(hit.map((i) => i.id)); w.out = [...new Set([...w.out, ...ids])];
      w.combos = keepers(w.picks || w.combos).filter((x) => !W.partsOf(x).some((y) => ids.has(y.id))); w.picks = null;
      changed = true; mode = "out"; done.push(`Took out ${hit.length === 1 ? short(hit[0].title) : `${hit.length} items (${nm})`}.`); continue;
    }
    const verb = /^(?:add|put|throw|use|include|toss|stick|get|give me|make|set)\b/.test(cl);
    if (!verb && !mode && !new RegExp(`\\b(?:as|is|for) (?:the |a |my )?(?:${TIERW})s?\\b`).test(cl)) return changed || notes.length || asks.length ? end() : null;
    // "the lugia as the main prize", "make the lugia the chase", "main prize is the lugia"
    let tier = null, nm = cl.replace(VERB, "").trim();
    const t1 = nm.match(new RegExp(`^(.+?)\\s+(?:(?:as|for|is|be|to|in|to be)\\s+)?(?:(?:the|a|an|my|our)\\s+)?(${TIERW})s?(?:\\s+(?:prize|card|spot|tier|item)s?)?$`)), t2 = nm.match(new RegExp(`^(?:the |a |my )?(${TIERW})s?(?:\\s+(?:prize|card|spot)s?)?\\s*(?:is|:|should be|as|will be)?\\s+(.+)$`));
    if (t1) { nm = t1[1]; tier = tierFor(t1[2]); } else if (t2) { tier = tierFor(t2[1]); nm = t2[2].replace(/^(be|is)\s+/, ""); }
    nm = nm.replace(TAIL, "").trim();
    nm = nm.replace(/^(?:(?:all )?(?:my|the)|all) (?=\d)/, "");
    const c = nm.match(/^(\d{1,4}) (?:of (?:my |the )?|more |x )?(.+)$/), bySet = c && +c[1] > 20 && /^(cards?|packs?|slabs?|raws?|singles?|stuff)$/.test(c[2]) && mine.some((i) => new RegExp(`(^|\\D)${c[1]}(\\D|$)`).test(String(i.set_name || ""))), n = c && !/^(gold|gym|cards? from)\b/.test(c[2]) && !bySet ? +c[1] : null; if (n) nm = c[2]; if (bySet) nm = `${c[2]} from ${c[1]}`;
    const best = /\b(best|top|most (?:expensive|valuable)|nicest)\b/.test(nm), cheap = /\b(cheapest|cheap)\b/.test(nm); nm = nm.replace(/\b(best|top|most (?:expensive|valuable)|nicest|cheapest|cheap)\b/g, "").trim();
    nm = nm.replace(/^(?:(?:the|my|a|an|some|few|couple|all|every|any|of|that|this|one)\s+)+/, (m) => (/one\s+$/.test(m) && /^piece/.test(nm.slice(m.length)) ? "one " : "")).trim() || "cards";
    let hit = matchItems(nm, mine), packs = false, units = n;
    // Packs out of a box you're opening: "120 chinese packs", "2 boxes of storm emeralda" (all the packs in them), "the storm emeralda box".
    const boxed = (l) => l.filter((i) => W.packsPerBox(i));
    if (/\bpacks?\b/.test(nm)) { const bare = nm.replace(/\b(?:booster )?packs?(?: of)?\b/g, " ").replace(/\s+/g, " ").trim(), l = bare ? boxed(matchItems(bare, mine)) : []; if (l.length && !hit.some((i) => !W.packsPerBox(i))) { hit = l; packs = true; } }
    if (/\bbox(es)?\b/.test(nm)) { const bare = nm.replace(/\b(?:booster )?box(?:es)?(?: of)?\b/g, " ").replace(/\s+/g, " ").trim(), l = boxed(hit.length ? hit : matchItems(bare, mine)); if (l.length && (!hit.length || l.length === hit.length || (n && !/\bpacks?\b/.test(nm)))) { if (!hit.length) hit = l; const free = new Map(pl().ok.map((u) => [u.it.id, u])), per = (i) => W.packsPerBox(i) || 1, cheapFirst = [...hit].sort((a, b) => (free.get(a.id)?.unitCost ?? 1e9) - (free.get(b.id)?.unitCost ?? 1e9));
      if (/\bpacks?\b/.test(nm)) packs = true;   // "100 packs from the chinese box": the number is packs
      else if (n) { let left = n; units = 0; for (const i of cheapFirst) { const k = Math.min(left, Math.floor((free.get(i.id)?.units || 0) / per(i))); units += k * per(i); left -= k; } units ||= n * per(l[0]); if (left > 0 && left < n) notes.push(`Only ${n - left} of those ${n} boxes are free for a wheel.`); }
      else if (!/\bboxes\b/.test(nm)) units = tier ? 1 : per(l[0]); } }
    if (packs && !n && /\bpack\b/.test(nm)) units = 1;
    else if (!packs && !n && !tier && !/\bbox(es)?\b/.test(nm) && hit.length === 1 && W.packsPerBox(hit[0])) packs = true;
    if (!hit.length) { notes.push(`I found no match for "${nm}".`); mode = "add"; continue; }
    const ok = new Map(pl().ok.map((u) => [u.it.id, u]));
    if ((best || cheap) && hit.some((i) => ok.has(i.id))) hit = hit.filter((i) => ok.has(i.id)).sort((a, b) => (best ? 1 : -1) * (ok.get(b.id).unitMarket - ok.get(a.id).unitMarket)).slice(0, n || (/[^s]s\b/.test(nm) && cheap ? hit.length : 1));
    // Several meant: "all my charizards", "the coins", "PSA 9s". One meant: "the lugia".
    const some = !n && /\b(some|a few|a couple)\b/.test(cl), many = !!n || /\b(all|every|some|any)\b/.test(cl) || nm.split(" ").some((x) => /^(\d+s|slabs|cards|raws|packs|boxes|coins|comics|singles|etbs|tins|games|funkos)$/.test(x) || (/[^s]s$/.test(x) && x.length > 4 && !hit.some((i) => new RegExp(`\\b${x.replace(/[^a-z0-9]/g, "")}\\b`).test(String(i.title).toLowerCase()))));
    const r = add(w, ctx, hit, tier, some ? 10 : units, many || (packs && units !== 1) || units > 1, nm);
    if (r.bad) { (r.bad.unhold || r.bad.choose ? asks : notes).push(r.bad.text); if (r.bad.unhold) extra.unhold = r.bad.unhold; if (r.bad.choose) extra.choose = r.bad.choose; } else if (r.choose) { asks.push(`${nm}: ${r.said}`); extra.choose = r.choose; } else if (r.did) { changed = true; done.push(r.did); } else notes.push(r.said);
    mode = "add";
  }
  if (w.wantMargin) { delete w.wantMargin; fill(w, pl().ok); const x = W.analyze(w.picks, pl().ok, w.cfg, w.fees).priceForMargin; if (x) { w.cfg.price = Math.ceil(x); done.push(`Priced for a ${Math.round(w.cfg.marginTarget * 100)}% margin.`); } }
  return end();
}

// A tap on "which one?" or "use it anyway".
export function wheelAdd(ids, tier, ctx, off) {
  const w = copy(ctx.wheel); if (off) { if (!w.picks) fill(w, W.pool(ctx.items, ctx.shows, w.cfg).ok); w.picks = w.picks.filter((x) => !W.partsOf(x).some((y) => y.id === off)); w.out.push(off); }
  const r = add(w, ctx, ctx.items.filter((i) => ids.includes(i.id)), tier, null, true); if (r.bad) return r.bad; if (!r.did) return { text: r.said };
  fill(w, W.pool(ctx.items, ctx.shows, w.cfg).ok); return { text: `${r.did} ${summary(w, ctx.items, ctx.shows)}`, wheel: w };
}
