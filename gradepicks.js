// Grade picks: match raw cards to the PriceCharting daily list already on this PC (no API calls, no cost) and
// return raw / PSA 9 / PSA 10 for each. The app does the fee math so Saint can flip Bulk vs Value live.
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/pok[eé]mon|black star|promos?|\b(the|and|of)\b|&/g, " ").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const SKIP = /\b(box|pack|etb|tin|bundle|booster|collection|lot|binder|case|blister|sleeve|deck|slab)\b/i;
const ODD = /\[(reverse|1st|jumbo|staff|prerelease|stamped|holo reverse)|reverse holo|1st edition|jumbo/i;
const $ = (c) => (typeof c === "number" ? +(c / 100).toFixed(2) : null);

export function numberOf(it) {
  const n = String(it.card_number || "").replace(/^#/, "").split("/")[0].trim();
  if (n) return n.replace(/^0+(?=\d)/, "").toLowerCase();
  const m = String(it.title || "").match(/#?\b([a-z]{0,4}\d{1,4}[a-z]?)\s*\/\s*[a-z]{0,4}\d{1,4}\b|#([a-z]{0,4}\d{1,4}[a-z]?)\b/i);
  return m ? (m[1] || m[2]).replace(/^0+(?=\d)/, "").toLowerCase() : "";
}
export function nameOf(it) {
  return norm(String(it.title || "").replace(/#?\b[a-z]{0,4}\d{1,4}[a-z]?\s*\/\s*[a-z]{0,4}\d{1,4}\b.*$/i, "").replace(/#\S+/g, ""));
}
export const isRawCard = (it) => !it.owner && it.status !== "sold" && !it.grader && ["tcg", "sports_cards", "non_sports_cards"].includes(it.category) && !SKIP.test(it.title || "");

// Card language from the item ("JP", "Japanese", "Chinese (Simplified)") and from a price-list set name ("Pokemon Korean ...").
const LANG_WORDS = /japanese|chinese|korean|german|french|italian|spanish|portuguese/;
export const langOf = (s) => { const t = String(s || "").toLowerCase().trim(); return /^(jp|ja|jpn)\b|japan/.test(t) ? "japanese" : /^(zh|cn|chs|cht)\b|chin/.test(t) ? "chinese"
  : /^(ko|kr)\b|korea/.test(t) ? "korean" : /^de\b|germ|deutsch/.test(t) ? "german" : /^fr\b|fren/.test(t) ? "french" : /^it\b|ital/.test(t) ? "italian"
  : /^es\b|spani/.test(t) ? "spanish" : /^pt\b|portug/.test(t) ? "portuguese" : /^(en|eng)\b|english/.test(t) ? "english" : ""; };
// One card → best row (or null). `search(text)` is pc-local's word search.
export function matchCard(it, search) {
  const name = nameOf(it), num = numberOf(it), set = norm(it.set_name), myLang = langOf(it.language || it.lang);
  if (!name) return null;
  const setWords = set.split(" ").filter((w) => w.length > 2 && !/^(sun|moon|scarlet|violet|sword|shield|series|set)$/.test(w));
  const cands = search(`${it.set_name || ""} ${name} ${num}`, 60).filter((r) => {
    const pn = String(r["product-name"] || ""); if (ODD.test(pn) || typeof r["loose-price"] !== "number") return false;
    // Same language only: a Japanese card is not priced off the Korean or English one (and an English card not off a Japanese one).
    const theirs = (String(r["console-name"] || "").toLowerCase().match(LANG_WORDS) || [""])[0];
    if (myLang && myLang !== "english" ? theirs !== myLang : myLang === "english" && theirs) return false;
    const base = norm(pn.replace(/\[.*?\]/g, "").replace(/#\S+/g, ""));
    if (base !== name && !base.startsWith(name + " ") && !name.startsWith(base + " ")) return false;
    if (num) { const rn = (pn.match(/#([a-z]{0,4}\d{1,4}[a-z]?)/i)?.[1] || "").replace(/^0+(?=\d)/, "").toLowerCase(); if (rn && rn !== num) return false; }
    return true;
  });
  if (!cands.length) return null;
  const setHits = (r) => { const c = norm(r["console-name"]); return setWords.filter((w) => c.includes(w)).length; };
  const best = Math.max(...cands.map(setHits));
  const pool = cands.filter((r) => setHits(r) === best);
  const target = Number(it.market) || 0;
  pool.sort((a, b) => (target ? Math.abs(a["loose-price"] / 100 - target) - Math.abs(b["loose-price"] / 100 - target) : (b["sales-volume"] || 0) - (a["sales-volume"] || 0)));
  const r = pool[0];
  return { match: `${r["console-name"]} · ${r["product-name"]}`, raw: $(r["loose-price"]), psa9: $(r["graded-price"]), psa10: $(r["manual-only-price"]),
    sales: r["sales-volume"] || 0, sure: !!num && (best > 0 || !setWords.length) && pool.length === 1 };
}

export function gradePicks(items, search) {
  const out = [];
  for (const it of items.filter(isRawCard)) {
    const m = matchCard(it, search);
    out.push({ id: it.id, title: it.title, set: it.set_name || "", qty: Number(it.qty) || 1, plan: it.attributes?.plan || "", cost: it.cost_total ?? null, photo: it.photo_path || it.photos?.[0] || null, ...(m || { match: null }) });
  }
  return out;
}

// Fee math, shared with the app. PSA Collectors Club: Bulk $31.99 (min 15 cards), Value $39.99 (cards up to $500).
export const PSA_TIERS = { bulk: { fee: 31.99, ship: 3, min: 15, label: "Bulk $31.99" }, value: { fee: 39.99, ship: 8, min: 1, label: "Value $39.99" } };
export function profit(p, tier, sellFee = 0.12) {
  const t = PSA_TIERS[tier]; const raw = p.raw ?? 0;
  const at = (g) => (g == null ? null : +(g * (1 - sellFee) - raw - t.fee - t.ship).toFixed(2));
  const n9 = at(p.psa9), n10 = at(p.psa10);
  // Chance of a 10 needed to break even, when a miss lands a 9.
  const be = n10 != null && n9 != null && n10 > 0 ? (n9 >= 0 ? 0 : -n9 / (n10 - n9)) : null;
  const verdict = n10 == null ? "none" : n9 != null && n9 >= 0 ? "safe" : n10 >= 100 ? "bet" : n10 >= 25 ? "maybe" : "no";
  return { n9, n10, be, verdict };
}
