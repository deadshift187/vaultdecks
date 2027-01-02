// Ask: answers plain questions about the collection on the device. No AI, no credits.
// answer(question, items) → { text, list?: item[], action?: { label, ids, plan } }
import { priceConfidence } from "./confidence.js";
import { findDupes, needsCert, certProblem } from "./checkrules.js";
const CATW = [
  [/pok[eé]mon|pkmn/, "tcg", /pok[eé]mon/], [/one ?piece/, "tcg", /one piece/], [/yu-?gi-?oh|ygo/, "tcg", /yu-?gi-?oh/], [/magic|mtg/, "tcg", /magic/],
  [/lorcana/, "tcg", /lorcana/], [/tcg|trading cards?/, "tcg"], [/non[- ]?sports?|nonsports?/, "non_sports_cards"], [/sports?|baseball|basketball|football|hockey|soccer|nba|nfl|mlb/, "sports_cards"],
  [/coins?|silver|gold(?! stars?)|bullion|morgan|dollar/, "coins"], [/comics?/, "comics"], [/games?|nintendo|playstation|xbox/, "video_games"],
  [/funko|pops?\b/, "funko"], [/lego/, "lego"], [/sneakers?|shoes?|jordans?/, "sneakers"], [/vinyl|records?/, "vinyl"], [/toys?/, "toys"],
];
// Labels for a category-only answer (same order of checks as CATW; items not "cards", since a game includes boxes and packs).
const CATL = [[/pok[eé]mon|pkmn/, "Pokémon item", "Pokémon items"], [/one ?piece/, "One Piece item", "One Piece items"], [/yu-?gi-?oh|ygo/, "Yu-Gi-Oh item", "Yu-Gi-Oh items"],
  [/\b(magic|mtg)\b/, "Magic item", "Magic items"], [/lorcana/, "Lorcana item", "Lorcana items"], [/\btcg\b/, "TCG item", "TCG items"], [/\bnon[- ]?sports?\b|\bnonsports?\b/, "non-sports item", "non-sports items"], [/\b(sports?|baseball|basketball|football|hockey|soccer|nba|nfl|mlb)\b/, "sports card", "sports cards"],
  [/\b(coins?|silver|gold|bullion|morgan|dollar)\b/, "coin", "coins"], [/\bcomics?\b/, "comic", "comics"], [/\b(video )?games?\b|nintendo|playstation|xbox/, "video game", "video games"],
  [/funko|\bpops?\b/, "Funko", "Funkos"], [/lego/, "LEGO set", "LEGO sets"], [/\b(vinyl|records?)\b/, "record", "records"], [/\btoys?\b/, "toy", "toys"]];
// Whole words only: "magician" is not Magic, "Gold Star" is not a coin.
const wb = (re) => new RegExp(`\\b(?:${re.source})\\b`);
// One language per item for breakdowns: the saved language (codes like JP/EN folded in), else a language word in the title, else English.
const LANGN = [["Japanese", /^(jp|ja|jpn)$|japanese/], ["Chinese", /^(cn|zh|chs|cht)$|chinese/], ["Korean", /^(ko|kr)$|korean/], ["English", /^(en|eng)$|english/], ["German", /^de$|german/], ["French", /^fr$|french/], ["Italian", /^it$|italian/], ["Spanish", /^es$|spanish/]];
export function langOf(i) {
  const said = String(i?.language || "").toLowerCase().trim();
  if (said) return LANGN.find(([, re]) => re.test(said))?.[0] || i.language;
  const t = String(i?.title || "").toLowerCase();
  return LANGN.find(([n, re]) => n !== "English" && new RegExp(`\\b(${re.source.split("|").pop()})\\b`).test(t))?.[0] || "English";
}
const PLANW = [[/(my )?(personal )?collection|\bpc\b|keep(ers)?/, "pc"], [/hold|holding|vault/, "hold"], [/^grad(e|ing)\b|grad(e|ing) (pile|later)|to grade/, "grade"],
  [/sell|singles?/, "sell"], [/wheels?/, "wheel"]];
const GRADERS = ["psa", "bgs", "beckett", "cgc", "sgc", "tag", "ngc", "pcgs", "anacs", "cbcs"];
// Whole dollars stay whole ("$40"); anything with cents shows both digits ("$1,345.40", never "$1,345.4").
const money = (n) => { const v = Math.round((n || 0) * 100) / 100, d = v % 1 ? 2 : 0; return "$" + v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); };
// What-if selling ("if I sold everything"): about what's in hand, not past sales.
const HYPO = /\bif i (sold|sell|sale)\b|\b(sold|sell|sale of) (it all|everything|all of it|all my|the lot|my whole)\b|\bwere to sell\b|\bwhen i sell\b/;
const val = (i) => (Number(i.market) || 0) * (i.qty || 1);
// Speech-to-text slips: "pikachus" finds Pikachu, "charzard" Charizard, "umbrion" Umbreon, "one peice" One Piece.
// Plural or 1 typo (2 for 8+ letters, a swap counts as 1) on words of 5+ letters; short words must match as typed.
export function typoDist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
  return d[a.length][b.length];
}
export function wordHit(s, w) {
  if (s.includes(w)) return true;
  if (w.length < 5) return false;
  if (w.endsWith("s") && s.includes(w.slice(0, -1))) return true;
  const max = w.length >= 8 ? 2 : 1;
  return s.split(/[^a-z0-9]+/).some((tok) => tok.length >= 4 && typoDist(tok, w, max) <= max);
}
// Inventory search box: every word must appear (any order: "charizard psa 10"), in title/set/number/grade/cert/SKU/brand.
// A word that matches nothing as typed gets the same typo/plural forgiveness as Ask. Returns a test for one item.
export function invSearch(items, q) {
  const words = String(q || "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return () => true;
  const hay = (i) => [i.title, i.set_name, i.card_number ?? i.number, i.variant, i.grader, i.grade, i.cert, i.sku, i.brand, i.language].filter(Boolean).join(" ").toLowerCase();
  const all = (items || []).map(hay);
  const fuzzy = new Set(words.filter((w) => !all.some((s) => s.includes(w))));
  // 1-2 character words ("v", "ex", "10") must be a whole word, or "mew v" finds every title with a v in it.
  // A short number typed alone still matches part of a cert or card number ("48").
  const short = (s, w) => (" " + s.replace(/[^a-z0-9]+/g, " ") + " ").includes(" " + w + " ");
  const test = (starts) => (s) => words.every((w, k) => w.length <= 2 && !(words.length === 1 && /^\d+$/.test(w)) ? short(s, w) || (starts && k === words.length - 1 && (" " + s.replace(/[^a-z0-9]+/g, " ")).includes(" " + w)) : fuzzy.has(w) ? wordHit(s, w) : s.includes(w));
  // Still typing the last word ("amazing s"): when it isn't a whole word anywhere, the start of one counts.
  const exact = test(false), ok = all.some(exact) || /\s$/.test(String(q)) ? exact : test(true);
  return (i) => ok(hay(i));
}
const txt = (i) => [i.title, i.set_name, i.card_number ?? i.number, i.variant, i.grader, i.grade, i.cert, i.brand, i.category].filter(Boolean).join(" ").toLowerCase();
// One game/category per item for breakdowns: the card game by name, else the category in plain words.
const GAMEN = [["Pokémon", /pok[eé]mon/], ["One Piece", /one piece/], ["Yu-Gi-Oh", /yu-?gi-?oh/], ["Magic", /\bmagic: the gathering\b|\bmtg\b/], ["Lorcana", /lorcana/]];
const CATN = { tcg: "Other card games", sports_cards: "Sports cards", non_sports_cards: "Non-sports cards", coins: "Coins", comics: "Comics", video_games: "Video games", funko: "Funko", lego: "LEGO", sneakers: "Sneakers", vinyl: "Vinyl", toys: "Toys", magazines: "Magazines", memorabilia: "Memorabilia", movies: "Movies", other: "Other" };
export function gameOf(i) { const s = txt(i); return (i?.category === "tcg" && GAMEN.find(([, re]) => re.test(s))?.[0]) || CATN[i?.category] || "Other"; }   // same rule as the "pokemon" filter: card games by name, film cells etc. by category
const planOf = (i) => i.attributes?.plan || "";

// Whole local days as YYYY-MM-DD, so "today" means today where you are (item dates are plain days).
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Short title for inline lists: drop "(...)" and " - ..." tails, cut at a word, mark the cut with "…".
export const short = (s, max = 32) => { const t = String(s || "Untitled").replace(/\s*\(.*?\)|\s+-\s+.*$/g, "").trim();
  if (t.length <= max) return t; const cut = t.slice(0, max + 1).replace(/\s+\S*$/, ""); return (cut.length >= max * 0.5 && cut.length <= max ? cut : t.slice(0, max)).replace(/[\s,:;·-]+$/, "") + "…"; };
const dayOf = (i) => { const s = String(i.received_at || i.created_at || ""); return s.length > 10 ? ymd(new Date(s)) : s.slice(0, 10); };
// One day: "on the 17th", "dec 17", "december 17th", "12/17". A day with no month is this month (last month if it hasn't come yet).
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export const DAY_RE = /\b(?:on )?(?:the )?(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?|(\d{1,2})(?:st|nd|rd|th)(?: of (jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*)?|(\d{1,2})\/(\d{1,2}))\b/;
function oneDay(q, now) {
  const m = q.match(DAY_RE); if (!m) return null;
  let mo, d;
  if (m[1]) { mo = MONTHS.indexOf(m[1].slice(0, 3)); d = +m[2]; }
  else if (m[3]) { if (!m[4] && !/^(on|the) /.test(m[0])) return null;   // "1st edition" isn't a date; "on the 17th" is
    d = +m[3]; mo = m[4] ? MONTHS.indexOf(m[4].slice(0, 3)) : now.getMonth(); if (!m[4] && d > now.getDate()) mo -= 1; }
  else { mo = +m[5] - 1; d = +m[6]; }
  if (!(d >= 1 && d <= 31) || mo < -1 || mo > 11) return null;
  let y = now.getFullYear(); const day = new Date(y, mo, d); if (day > now) day.setFullYear(y - 1);
  const next = new Date(day); next.setDate(day.getDate() + 1);
  return { label: `on ${day.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`, from: ymd(day), to: ymd(next), text: m[0] };
}
// R251: a whole month: "in november", "december", "nov 2025" (the latest one that has started). "may"/short names only after "in"/"during".
const MONTHF = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function oneMonth(q, now) {
  const m = q.match(/\b(?:in |during |for |from |of )?(january|february|march|april|june|july|august|september|october|november|december|(?:in|during) (?:may|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec))\b(?:,? (20\d\d))?/); if (!m) return null;
  if (!/^(in|during|for|from|of) /.test(m[0]) && !/\b(came|come|bought|buy|got|get|spent|spend|paid|pay|sold|sell|added|scanned|arrived|picked up|made)\b/.test(q)) return null;   // "march charizard" isn't a date
  const mo = MONTHS.indexOf(m[1].replace(/^(in|during) /, "").slice(0, 3)); if (mo < 0) return null;
  let y = m[2] ? +m[2] : now.getFullYear(); if (!m[2] && mo > now.getMonth()) y -= 1;
  const from = new Date(y, mo, 1); if (from > now) return null;
  return { label: `in ${MONTHF[mo]}${m[2] || y !== now.getFullYear() ? " " + y : ""}`, from: ymd(from), to: ymd(new Date(y, mo + 1, 1)), text: m[0] };
}
function span(q, now) {
  const m = q.match(/\b(today|yesterday|this week|last week|this month|last month|(?:last|past) (\d{1,3}) days)\b/); if (!m) return oneDay(q, now) || oneMonth(q, now);
  const at = (back) => { const d = new Date(now); d.setDate(d.getDate() - back); return ymd(d); };
  const wd = (now.getDay() + 6) % 7, y = now.getFullYear(), mo = now.getMonth();
  const r = { today: [at(0), at(-1)], yesterday: [at(1), at(0)], "this week": [at(wd), at(-1)], "last week": [at(wd + 7), at(wd)],
    "this month": [ymd(new Date(y, mo, 1)), at(-1)], "last month": [ymd(new Date(y, mo - 1, 1)), ymd(new Date(y, mo, 1))] }[m[1]]
    || [at(Number(m[2]) - 1), at(-1)];
  return { label: m[2] ? `over the last ${m[2]} days` : m[1], from: r[0], to: r[1], text: m[0] };   // R252: cut from the name words too
}

const CHANNELS = [[/\b(?:on |at |thru |through |from )?whatnot\b/, "whatnot", "on Whatnot"], [/\b(?:on |at |from )?e-?bay\b/, "ebay", "on eBay"],
  [/\b(?:on |at |from )?tik ?tok(?: shop)?\b/, "tiktok", "on TikTok Shop"], [/\b(?:on |at |from )?mercari\b/, "mercari", "on Mercari"],
  [/\b(?:on |at |from )?(?:facebook|fb)(?: marketplace)?\b/, "facebook", "on Facebook"], [/\b(?:on |at |from )?(?:instagram|insta|ig)\b/, "instagram", "on Instagram"],
  [/\b(?:on |at |at a |from )?(?:the )?card shows?\b/, "card_show", "at card shows"], [/\b(?:in |at )(?:the |my )?(?:store|shop)\b/, "in_store", "in store"],
  [/\b(?:on |at |from )?(?:the )?(?:vault )?market(?:place)?\b/, "market", "on the Market"]];
const niceDay = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || "")); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : String(d || ""); };
function filters(q, now = new Date(), ctx = {}) {
  const f = { tests: [], words: [] }, q0 = q;   // q0: the question before words get stripped out
  // "what can I sell today / tonight / right now" asks about the sell pile now, not things that came in today.
  if (/\bwhat (should|can|do) i (sell|list)\b|\bready to (sell|list)\b/.test(q)) q = q.replace(/\b(today|tonight|right now|now|this (morning|afternoon|evening))\b/g, " ");
  const when = span(q, now);
  if (when?.text) q = q.replace(when.text, " ");   // a date isn't a name or a grade
  // Past sales ("what did I sell", "my sales", "sold this month") look at sold items, dated by the sale. "What should I sell" is not this.
  const sales = /\bsold\b|\b(did|have) i sell\b|\bi sell\b(?! ?(it|them|this|these))|\b(my )?sales\b/.test(q) && !/\b(should|to|could|can|would) i sell\b|\bwhat to sell\b/.test(q)
    && !HYPO.test(q);   // "if I sold everything" is a what-if about what's in hand, not past sales
  // Profit on what sold: "what did I make", "how much did I earn", "profit this month", "profit on Whatnot". "Am I up or down" stays unrealized.
  const realized = /\b(did i|have i|i) (make|made|earn|earned|clear|cleared|net|netted)\b|\bhow much (did i )?(make|made|earn|earned)\b|\brealized\b|\bprofit (on|from) (my )?(sales|sold)\b/.test(q)
    || (/\bprofit\b/.test(q) && ctx.anySold !== false && (!!when || CHANNELS.some(([re]) => re.test(q)))); // with no sales yet, "profit last month" stays about what came in
  if (realized && !/\b(should|could|would)\b/.test(q) && !HYPO.test(q)) { f.status = "sold"; f.realized = true; }
  // R253: "best sale", "biggest sales", "worst sale", "most profitable sale": rank what sold, never what's in hand.
  { const sm = q.match(/\b(best|biggest|largest|top|highest|worst|smallest|lowest|cheapest|most profitable|least profitable)( \d+)? sales?\b/);
    if (sm) { f.status = "sold"; f.saleSup = /profitable/.test(sm[1]) ? (/least/.test(sm[1]) ? "profit-low" : "profit") : /worst|smallest|lowest|cheapest/.test(sm[1]) ? "low" : "high"; q = q.replace(sm[0], " "); } }
  if (sales) f.status = "sold";
  // Where it sold ("on Whatnot", "eBay sales", "on the Market"): sold_on is the channel key; sold_at is the date.
  if (f.status === "sold") for (const [re, k, label] of CHANNELS) { const m = q.match(re); if (m) { f.tests.push((i) => i.sold_on === k); f.chan = label; q = q.replace(m[0], " "); break; } }
  // Where you bought it ("from Whatnot", "bought on eBay", "from the card shop"): filters in-hand items by source.
  else for (const [re, k, label] of [...CHANNELS, [/\b(?:from |at )?(?:the |a )?(?:local )?(?:card shop|lcs|shop)\b/, "card_shop", "from a card shop"]]) {
    const m = q.match(re); if (!m || (k === "card_shop" && !/\b(card shop|lcs|from (the |a )?shop)\b/.test(q))) continue;
    f.tests.push((i) => i.source === k); f.chan = label.replace(/^on /, "from "); q = q.replace(m[0], " "); break;
  }
  const dayFor = (i) => (f.status === "sold" ? String(i.sold_at || "").slice(0, 10) : dayOf(i));
  if (when) { f.when = when.label; f.tests.push((i) => { const d = dayFor(i); return d >= when.from && d < when.to; }); }
  for (const [re, cat, name] of CATW) if (wb(re).test(q)) { f.tests.push((i) => i.category === cat && (!name || name.test(txt(i)))); f.cat = true; f.catWords = q.match(wb(re))[0].split(/\s+/);
    // R210 label when the category is the whole question: "29 One Piece items", "4 coins" (not "29 items matching").
    const L = CATL.find(([r]) => r.test(q))?.slice(1); if (L) { f.gradeL = L; f.gradeN = f.tests.length; f.catL = L; } break; }
  const g0 = f.tests.length;   // R207: grading filters start here, for a "36 PSA 10s" label
  const g = GRADERS.find((x) => new RegExp(`\\b${x}\\b`).test(q));
  const gm = q.replace(/\$\s?\d[\d,.]*|\b(over|under|above|below|between|than|and|to)\s+\d[\d,.]*/g, " ").match(/\b(psa|bgs|cgc|sgc|tag|ngc|pcgs|ms|pr|pf)?\s?(10|9\.5|9|8\.5|8|7|6|[1-6]\d|70)(?=s?\b)(?!\s*(items?|cards?|of|most|top|\$))/);
  if (g) f.tests.push((i) => String(i.grader || "").toLowerCase().replace("beckett", "bgs").startsWith(g === "beckett" ? "bgs" : g));
  // A grade needs a grader or grade word, or the "9s" form ("how many 9s" = grade 9).
  if (gm && (g || /\b(gem|grade|graded|ms|pr|pf|psa|cgc|bgs|ngc|pcgs)\b/.test(q) || /\b(10|9\.5|9|8\.5|8|7|6)s\b/.test(q))) {
    // "PSA 9 or better / or higher / and up / 9+ / at least 9" = that grade and above, not exactly that grade.
    const upRe = /\bor (better|higher|above|up)\b|\band (up|above|higher|over)\b|(\d)\+|\bat least\b|\bminimum\b|\bor more\b/;
    if (upRe.test(q)) { const min = Number(gm[2]); f.tests.push((i) => Number(String(i.grade || "").match(/\d+(\.\d+)?/)?.[0]) >= min); f.pic = `${g ? g.toUpperCase() + " " : ""}${gm[2]} or better`; q = q.replace(/\bor (better|higher|above|up)\b|\band (up|above|higher|over)\b|\bat least\b|\bminimum\b|\bor more\b/g, " "); }
    else { f.tests.push((i) => String(i.grade || "").replace(/[^\d.]/g, "") === gm[2]); f.gx = gm[2]; } }
  if (/\bslabs?\b/.test(q)) f.tests.push(Object.assign((i) => !!i.grader || i.type === "slab", { slab: true }));   // a slab saved before its grader is filled in is still a slab
  else if (/\bgraded\b/.test(q)) f.tests.push((i) => !!i.grader);
  if (/\braw\b|ungraded/.test(q)) f.tests.push((i) => !i.grader && !((i.type ?? i.kind) === "sealed" || /\b(booster box|box|packs?|etb|elite trainer|tin|bundle|case)\b/i.test(i.title || "")));   // raw = ungraded singles, not sealed
  // R247: "how many cards" = singles (slabs + raw), not sealed product, coins, comics or magazines.
  if (/\bcards?\b/.test(q) && !/\b(slabs?|graded|sealed|box(es)?|packs?|coins?|comics?|card (game|shop)s?)\b/.test(q)) {
    f.tests.push((i) => !["sealed", "pack", "lot", "loose", "other"].includes(i.type ?? i.kind) && !["coins", "comics", "magazines", "toys", "movies"].includes(i.category)
      && !(!i.grader && /\b(booster box|box|packs?|etb|elite trainer|tin|bundle|case)\b/i.test(i.title || "")));
    f.cardW = true; }
  // R207 label for a grading-only question: "36 PSA 10s", "93 CGC slabs", "12 raw cards" (not "36 items matching").
  { const G = g && (g === "beckett" ? "BGS" : g.toUpperCase()), slabW = /\bslabs?\b|\bgraded\b/.test(q), rawW = /\braw\b|ungraded/.test(q);
    const base = G && f.gx ? `${G} ${f.gx}` : G ? `${G} slab` : f.gx ? "slab at grade " + f.gx : slabW ? "slab" : rawW ? "raw card" : f.cardW && !/ cards?$/.test(f.catL?.[0] || "") ? "card" : "";
    if (/ or better$/.test(f.pic || "") && f.tests.length - g0 >= 1) { f.gradeN = f.tests.length - g0; f.gradeL = [`slab ${f.pic}`, `slabs ${f.pic}`]; f.gradeP = true; }
    else if (base && !f.pic) { f.gradeN = f.tests.length - g0;
      f.gradeL = G && f.gx ? (slabW ? [`${base} slab`, `${base} slabs`] : [base, `${base}s`]) : f.gx && !G ? ["slab at grade " + f.gx, "slabs at grade " + f.gx] : [base, base + "s"]; } }
  // R225: a category plus a grading word: "22 One Piece slabs", "5 Pokémon PSA 10s" (not "22 items matching").
  if (f.catL && f.gradeL !== f.catL && f.gradeL && !f.gradeP && f.gradeN + 1 === f.tests.length && / item$/.test(f.catL[0])) { const stem = f.catL[0].replace(/ item$/, ""); f.gradeL = f.gradeL.map((s) => `${stem} ${s}`); f.gradeN = f.tests.length; }
  // Sealed by kind: "booster boxes", "packs", "ETBs" (each word is removed so it isn't searched again as a name word: titles say "Box", not "boxes").
  const unslab = (i) => !i.grader && (i.type ?? i.kind) !== "slab";   // R249: a graded promo "from an Elite Trainer Box" is a slab, not sealed
  const SEALK = [[/\bbooster box(es)?\b|\bbooster displays?\b/, (i) => unslab(i) && /\bbooster (box|display)\b/i.test(i.title || ""), "booster box"],   // R250: a figure "blind box" isn't a booster box
    [/\bbox(es)?\b/, (i) => unslab(i) && /\bbox\b/i.test(i.title || ""), "box"], [/\b(booster )?packs?\b/, (i) => unslab(i) && ((i.type ?? i.kind) === "pack" || /\bpacks?\b/i.test(i.title || "")), "pack"],
    [/\betbs?\b|\belite trainer( box(es)?)?\b/, (i) => unslab(i) && /\betb\b|elite trainer/i.test(i.title || ""), "ETB"]];
  const sk = SEALK.find(([re]) => re.test(q));
  if (sk) { f.sealN = true; f.tests.push(sk[1]); f.noun = [sk[2], `${sk[2]}${/box$/.test(sk[2]) ? "es" : "s"}`]; f.pic = f.noun[1]; q = q.replace(sk[0], " ").replace(/\bsealed\b/, " "); }
  else if (/\bsealed\b/.test(q)) { f.tests.push((i) => ["sealed", "pack"].includes(i.type ?? i.kind) || unslab(i) && /\b(box|pack|etb|tin|bundle)\b/i.test(i.title || "")); f.noun = ["sealed item", "sealed items"]; f.pic = "sealed"; f.sealN = true; }   // R216: "63 sealed items", not "63 items matching"
  if (/in transit|on the way|coming/.test(q)) f.status = "in_transit";
  if (/\blisted\b/.test(q)) f.status = "listed";
  // Language is the item's saved language (an item with none saved counts as English unless its title says otherwise).
  const LANGQ = [["japanese", /\b(japanese|jp|jpn)\b/], ["chinese", /\b(chinese|cn)\b/], ["korean", /\bkorean\b/], ["english", /\b(english|eng)\b/], ["german", /\bgerman\b/], ["french", /\bfrench\b/], ["italian", /\bitalian\b/], ["spanish", /\bspanish\b/]];
  const lq = LANGQ.find(([, re]) => re.test(q))?.[0];
  if (lq) { f.lang = lq; f.tests.push((i) => { const said = String(i.language || "").toLowerCase(); const t = String(i.title || "").toLowerCase();
    const CODES = { japanese: /^(jp|ja|jpn)$/, english: /^(en|eng)$/, chinese: /^(cn|zh|chs|cht)$/, korean: /^(ko|kr)$/, german: /^de$/, french: /^fr$/ };
    if (said) return said.includes(lq) || !!CODES[lq]?.test(said);
    const foreign = LANGQ.find(([n, re]) => n !== "english" && re.test(t))?.[0]; return lq === "english" ? !foreign : foreign === lq; });
    // R218 label: "106 Japanese cards", "17 Japanese PSA 10s" (not "106 items matching").
    const LN = lq[0].toUpperCase() + lq.slice(1);
    if (f.gradeL && f.gradeN === f.tests.length - 1 - (f.when ? 1 : 0)) { f.gradeL = f.gradeL.map((s) => `${LN} ${s}`); f.gradeN++; }   // R254: a date filter doesn't count
    else if (f.tests.length === 1 && !f.pic) { const u = /\bslabs?\b/.test(q0) ? "slab" : /\bcards?\b/.test(q0) ? "card" : "item"; f.pic = LN; f.noun = [`${LN} ${u}`, `${LN} ${u}s`]; } }
  // R249: "Japanese booster boxes", "sealed Pokémon" say so: "6 Japanese boxes", "55 Pokémon sealed items" (not "6 boxes matching").
  { const cl = f.sealN && CATL.slice(0, 6).find(([r]) => r.test(q0))?.[1].replace(/ (item|card)$/, "");
    if (f.sealN && (f.lang || cl)) { const pre = [f.lang && f.lang[0].toUpperCase() + f.lang.slice(1), cl].filter(Boolean).join(" ");
      f.noun = f.noun.map((s) => `${pre} ${s}`); f.pic = f.noun[1]; f.nounFull = true; if (!f.words.length) { f.gradeL = f.noun; f.catL = null; } } }
  // Vintage = before 2004 (same line the grading odds use).
  // Year of the card/item: "cards from 1999", "1999 cards", "before 2000", "after 2015" (not "$1999").
  { const yOf = (i) => Number(String(i.year || "").match(/\b(1[6-9]\d\d|20\d\d)\b/)?.[1]) || 0;
    const ym = q.match(/\b(from|in|made in|released in|before|older than|pre|after|newer than|since)[ -]((?:1[89]|20)\d\d)\b/) || q.match(/(?<![$\d.,])\b((?:1[89]|20)\d\d)\s+(cards?|items?|slabs?|stuff|sets?|pok[eé]mon)\b/);
    if (ym && !/\b(sold|sell|sales?|bought|buy|came in|arrived|received|paid|spent|made)\b/.test(q)) { const [op, y] = ym.length === 3 && /^\d/.test(ym[1]) ? ["from", +ym[1]] : [ym[1], +ym[2]];
      const test = /before|older|pre/.test(op) ? (i) => yOf(i) > 0 && yOf(i) < y : /after|newer|since/.test(op) ? (i) => yOf(i) > (op === "since" ? y - 1 : y) : (i) => yOf(i) === y;
      f.tests.push(test); f.pic = /before|older|pre/.test(op) ? `from before ${y}` : /after|newer/.test(op) ? `from after ${y}` : op === "since" ? `from ${y} on` : `from ${y}`; q = q.replace(ym[0], " "); } }
  if (/\bvintage\b/.test(q) && !/most vintage/.test(q)) f.tests.push((i) => { const y = Number(String(i.year || "").match(/\b(1[6-9]\d\d|20\d\d)\b/)?.[1]); return y > 0 && y < 2004; });
    if (/\bvintage\b/.test(q) && !/most vintage/.test(q)) { if (f.gradeL && f.gradeN === f.tests.length - 1) { f.gradeL = f.gradeL.map((s) => `vintage ${s}`); f.gradeN++; }   // R225: "30 vintage slabs"
      else if (f.tests.length === 1 && !f.pic) { const u = /\bslabs?\b/.test(q0) ? "slab" : /\bcards?\b/.test(q0) ? "card" : "item"; f.pic = "vintage"; f.noun = [`vintage ${u}`, `vintage ${u}s`]; } }
  if (/no price|unpriced|missing prices?|without (a )?price/.test(q)) { f.tests.push((i) => !(("comp_market" in i ? i.comp_market : i.market) > 0)); f.pic = "with no price yet"; q = q.replace(/no price( yet)?|unpriced|missing prices?|without (a )?price/, " "); }
  // Same rule as Check-up: a slab with no grade saved ("slabs with no grade", "missing grades").
  if (/\b(no|missing|without) (a )?grades?( saved)?\b|\bgrade (is )?missing\b/.test(q)) { f.tests.push((i) => i.type === "slab" && !i.grade); f.pic = "slab with no grade saved"; f.tests = f.tests.filter((t) => !t.slab); q = q.replace(/\b(no|missing|without) (a )?grades?( saved)?\b|\bgrade (is )?missing\b/, " "); }
  // Same rule as Check-up: a PSA/CGC/BGS/SGC slab with no cert number.
  // R205 odd certs: "bad / wrong / partial / typo cert numbers", "certs that look wrong", "which certs are off".
  const oddCert = /\b(bad|wrong|partial|odd|broken|invalid|incomplete|mistyped|typo'?d?|messed up|weird)\s+(cert numbers?|certs|cert)\b|\bcerts?( numbers?)?\s+(that )?(are |is |look(s)? )?(wrong|off|bad|partial|weird|invalid|incomplete|messed up)\b|\bcert typos?\b/;
  if (oddCert.test(q)) { f.tests.push((i) => !!certProblem(i)); f.pic = "with a cert that looks wrong"; f.tests = f.tests.filter((t) => !t.slab); f.noun = ["slab with a cert that looks wrong", "slabs with a cert that looks wrong"]; q = q.replace(oddCert, " "); }
  if (/\b(no|missing|without) (a )?cert(s| numbers?)?\b|\bneeds? (a )?cert\b/.test(q)) { f.tests.push(needsCert); f.pic = "missing a cert number"; f.tests = f.tests.filter((t) => !t.slab); q = q.replace(/\b(no|missing|without|needs?) (a )?cert(s| numbers?)?\b/, " "); }   // the found price: a value floor is not a price
  // "What has no cost" lists them (cost saved as 0 = not entered, same as Check-up), instead of answering with profit.
  if (/\b(no|missing|without)( an?)? costs?\b|\buncosted\b|\bcosts? (is |are )?missing\b|\bhaven.?t (entered|put|added) (an? |the )?costs?\b/.test(q)) {
    f.noCost = true; f.tests.push((i) => !(Number(i.cost_total) > 0) && !(Number(i.cost) > 0));
    q = q.replace(/\b(have |with )?(no|missing|without)( an?)? costs?( entered)?\b|\buncosted\b|\bcosts? (is |are )?missing\b/, " "); }   // so "how many with no cost" isn't a name search for "no cost"
  const hasPic = (i) => !!(i.photo_path || (Array.isArray(i.photos) && i.photos.length) || i.attributes?.img_official);
  if (/\b(no|missing|without) (a )?(photos?|pics?|pictures?|images?)\b|\bneeds? (a )?(photos?|pics?)\b/.test(q)) { f.tests.push((i) => !hasPic(i)); f.pic = "without a photo"; q = q.replace(/\b(no|missing|without|needs?) (a )?(photos?|pics?|pictures?|images?)\b/, " "); }
  else if (/\b(with|have|has|got) (a )?(photos?|pics?|pictures?|images?)\b/.test(q)) { f.tests.push(hasPic); f.pic = "with a photo"; q = q.replace(/\b(with|have|has|got) (a )?(photos?|pics?|pictures?|images?)\b/, " "); }
  // Price range: "between 50 and 100", "$50-$100", "$50 to $100" (needs "between" or a $, so years aren't read as prices).
  const rng = q.match(/\bbetween\s*\$?(\d[\d,]*(?:\.\d+)?)\s*(?:and|&|-|–|to)\s*\$?(\d[\d,]*(?:\.\d+)?)/) || q.match(/\$(\d[\d,]*(?:\.\d+)?)\s*(?:-|–|to)\s*\$?(\d[\d,]*(?:\.\d+)?)/);
  if (rng) { const [lo, hi] = [rng[1], rng[2]].map((x) => Number(x.replace(/,/g, ""))).sort((a, b) => a - b);
    f.tests.push((i) => Number(i.market) >= lo && Number(i.market) <= hi && Number(i.market) > 0); f.pic = `between ${money(lo)} and ${money(hi)}`; q = q.replace(rng[0], " "); }
  const over = q.match(/(?:over|above|more than|>)\s*\$?(\d[\d,]*)/), under = q.match(/(?:under|below|less than|<)\s*\$?(\d[\d,]*)/);
  f.rangeL = [over && `over $${over[1]}`, under && `under $${under[1]}`].filter(Boolean).join(" and ");   // R242: "1 without a photo over $50", not "matching"
  // "paid over $100", "cost under 20", "bought for more than 50": compare what you paid per piece, not the market price.
  const byCost = (over || under) && /\b(paid|pay|cost|costs|spent|spend|bought (it |them )?for)\b/.test(q);
  if (byCost) f.costRange = true;
  const costEach = (i) => Number(i.cost) > 0 ? Number(i.cost) : Number(i.cost_total) > 0 ? Number(i.cost_total) / Math.max(Number(i.qty) || 1, 1) : 0;
  if (over) f.tests.push(byCost ? (i) => costEach(i) > Number(over[1].replace(/,/g, "")) : (i) => (Number(i.market) || 0) > Number(over[1].replace(/,/g, "")));
  if (under) f.tests.push(byCost ? (i) => costEach(i) > 0 && costEach(i) < Number(under[1].replace(/,/g, "")) : (i) => Number(i.market) > 0 && Number(i.market) < Number(under[1].replace(/,/g, "")));   // no price = unknown, not "under"
  // Anything quoted, or after "find/show/search/named", is a name search.
  q = q.replace(/\s+(?:sorted |ordered )?by (?:value|price|worth)\b/, "");   // "list my charizards by value": lists are already most valuable first
  const setsQ = /\b(what|which) sets\b.*\b(most|have)\b/.test(q);   // "what sets do I have the most of" is a breakdown, not a name search
  const named = q.match(/"([^"]+)"/)?.[1] || !setsQ && q.match(/\b(?:find|search|named|called|show me|list(?: all)?(?: my| of my)?|where(?:'s| is)(?: my)?|any|do i have(?: a| any)?)\s+(.+?)(?:\s+(?:in|from|to|that|over|under|graded|slabs?)\b|[?.!]|$)/)?.[1];
  const loose = !named && (
    // "how many charizard", "what's a charizard base worth", "how much is my dark magician", "price of blastoise"
    q.match(/\bhow many\s+(.+?)(?:\s+(?:do i|are|is|in|from|over|under|that|worth|more than|less than|above|below|between|cost|costing|priced)\b|[?.!]|$)/)?.[1]
    || q.match(/\bwhat(?:'s|s| is| are)\s+(?:a |an |my |the |all |those )?(.+?)\s+(?:worth|going for|selling for)\b/)?.[1]
    || q.match(/\b(?:did|do) i (?:pay|spend) (?:for|on)\s+(?:a |an |my |the |all |those )?(.+?)(?:[?.!]|$)/)?.[1]   // "how much did I pay for lugia"
    || q.match(/\b(?:profit|profits|gain|gains|loss|losses|up|down|made|make|making)\s+(?:on|from|with)\s+(?:a |an |my |the |all |those )?(.+?)(?:[?.!]|$)/)?.[1]   // R226: "profit on my charizards", "am I up on lugia"
    || q.match(/\b(?:how much (?:is|are|for)|price (?:of|on|for)|value of)\s+(?:a |an |my |the |all )?(.+?)(?:\s+(?:worth|in|over|under)\b|[?.!]|$)/)?.[1]);
  if (named || loose) {
    const stop = new Set(["what", "whats", "that", "which", "came", "come", "bought", "got", "added", "arrived", "i",   // R254: "value of what came in this week"
      "my", "the", "all", "a", "an", "of", "cards", "card", "items", "item", "stuff", "everything", "slabs", "slab", "graded", "ungraded", "raw", "coins", "coin", ...GRADERS,
      "it", "i", "do", "did", "with", "that", "which", "get", "buy", "bought", "came", "come", "add", "added", "have", "own", "got", "there", "are", "is", "total", "worth", "value", "things", "tens", "nines", "sealed", "in", "hand", "collection", "inventory",
      "japanese", "jp", "jpn", "chinese", "cn", "korean", "english", "eng", "german", "french", "italian", "spanish", "vintage",
      "more", "than", "less", "over", "under", "above", "below", "between", "from", "sold", "sell", "selling", "sale", "sales"]);
    // Loose phrasings ("how many ...") also drop plan words, so "how many in the sell pile" stays a plan question.
    f.words = (named || loose).split(/[^a-z0-9#.]+/).filter((w) => w && !stop.has(w) && !CATW.some(([re]) => wb(re).test(w) && wb(re).test(q)) && !(f.catWords || []).includes(w)   // in context: "gold" in "gold star" isn't the coin word
      && (named || (!/^\d+s?$/.test(w) && w !== "pile" && !PLANW.some(([re]) => re.test(w)))));
    // R254: say the name the way items have it: "how many charizards" → matching "charizard" (only when the plain form is a real word in your items).
    if (ctx.items && f.words.length) { const H = ctx.items.map((i) => ` ${txt(i)} `).join("|"), hasW = (w) => new RegExp(`[^a-z0-9]${w.replace(/[.#]/g, "\\$&")}[^a-z0-9]`).test(H);
      f.words = f.words.map((w) => w.length > 3 && /[^s]s$/.test(w) && !hasW(w) && hasW(w.slice(0, -1)) ? w.slice(0, -1) : w); }
    // Exact match first; a word that matches nothing at all gets the typo/plural match (f.fuzzy, set by answer()).
    // R224: a word that some item has as a whole word matches whole words only ("mew" isn't "Mewtwo"); otherwise part of a word still counts ("pika").
    const wre = (w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.#*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
    const whole = new Set(ctx.items ? f.words.filter((w) => w.length >= 2 && ctx.items.some((i) => wre(w).test(String(i.title || "").toLowerCase()))) : []);   // decided on titles: a variant like "Pika Draw" doesn't stop "pika" finding Pikachu
    if (f.words.length) f.tests.push((i) => { const s = txt(i); return f.words.every((w) => f.fuzzy?.has(w) ? wordHit(s, w) : whole.has(w) ? wre(w).test(s) : s.includes(w)); });
  }
  // "lugia psa 10", "charizard cgc 9": with a grader/grade and no other search phrase, the extra words are a name (only words some item has, whole).
  // R232: superlatives too: "most expensive charizard", "cheapest lugia slab" used to answer for the whole collection.
  const superQ = /\bmost (valuable|expensive)\b|\bcheapest\b|\bleast valuable\b|\blowest\b|\bhighest\b|\bbiggest\b|\bbest\b|\bworst\b|\btop\s*\d*\b/.test(q)
    || /\b(average|avg|median|mean|total|count|newest|latest|oldest|recent|recently)\b/.test(q)
    || /\b(graded|ungraded|slabs?|raw|cards?|box(es)?|packs?|etbs?|elite trainer|sealed)\b/.test(q0)   // R244/R247/R249 (q0: the sealed words are already cut from q): "graded charizards", "raw pikachus"
    || /\bpiles?\b|\bin (the |my )?(hold|keep|keepers|grade|grading|sell|selling|wheel|pc|personal collection|vault)\b/.test(q);   // R242: "charizards in the wheel pile"   // R233: "average lugia price", "count my lugias", "newest charizard" too
  if (!named && !loose && (g || f.gx || f.gradeP || over || under || f.lang || f.chan || f.when || superQ || /^with(out)? /.test(f.pic || "")) && ctx.items) {   // R269: "charizards without a photo"   // R252: "charizards I bought this month"   // R218: "japanese charizard" too   // R217: "charizard over 100" too, not only with a grade   // a grade actually used: "$50" also looks like a grade but isn't one
    const BASIC = new Set(["how", "many", "what", "whats", "show", "me", "my", "the", "all", "worth", "value", "top", "best", "most", "valuable", "list", "find", "price", "graded",
      "slabs", "slab", "cards", "card", "items", "have", "do", "i", "is", "are", "in", "hand", "any", "got", "gem", "mint", "grade", "and", "or", "with", "for", "of", "s",
      "raw", "ungraded", "over", "under", "above", "below", "between", "than", "more", "less", "better", "higher", "least",
      "japanese", "jp", "jpn", "chinese", "cn", "korean", "english", "eng", "german", "french", "italian", "spanish", "vintage",
      "sold", "listed", "transit", "ebay", "whatnot", "dollars", "bucks", "each", "today", "week", "month", "year", "this", "last", "worth", "priced", "cost", "paid", "from", "under", "items",
      "sealed", "box", "boxes", "booster", "pack", "packs", "etb", "etbs", "elite", "trainer", "tin", "tins", "bundle", "bundles", "case", "cases", "on", "at", "bought", "got",
      "average", "avg", "median", "mean", "total", "count", "newest", "latest", "oldest", "recent", "recently", "came", "added", "price", "prices", "value",
      "that", "which", "who", "were", "was", "came", "come", "arrived", "bought", "buy", "got", "scanned", "added", "picked", "up",   // R252
      "per", "pile", "piles", "wheel", "wheels", "sell", "selling", "hold", "holding", "keep", "keepers", "grading", "pc", "personal", "collection", "vault"]);   // R242   // R233: aggregate words are never a name   // R220: sealed kinds are filters   // R208: languages are a filter, not a title word   // filter words, never a name
    const hay = ctx.items.map((i) => ` ${txt(i)} `);
    const has = (w) => hay.some((s) => new RegExp(`[^a-z0-9]${w.replace(/[.#]/g, "\\$&")}[^a-z0-9]`).test(s));
    const sing = (w) => has(w) ? w : w.length > 4 && /ies$/.test(w) && has(w.slice(0, -3) + "y") ? w.slice(0, -3) + "y" : w.length > 4 && /es$/.test(w) && has(w.slice(0, -2)) ? w.slice(0, -2) : w.length > 3 && /s$/.test(w) && has(w.slice(0, -1)) ? w.slice(0, -1) : w;   // R217: "charizards" → "charizard"
    const extra = q.replace(/\$\s?\d[\d,.]*/g, " ").replace(/[?.!,]/g, " ").split(/\s+/).map((w) => BASIC.has(w) || GRADERS.includes(w) ? w : sing(w)).filter((w) => w.length >= 3 && !BASIC.has(w) && !CATW.some(([re]) => wb(re).test(w)) && !(f.catWords || []).includes(w) && !GRADERS.includes(w) && !/^\d/.test(w) && !/^(ms|pr|pf)\d/.test(w)
      && hay.some((s) => new RegExp(`[^a-z0-9]${w.replace(/[.#]/g, "\\$&")}[^a-z0-9]`).test(s)));
    if (extra.length) { f.words.push(...extra); f.tests.push((i) => { const s = ` ${txt(i)} `; return extra.every((w) => s.includes(w)); }); }
    // R232/R246: a plain word no item has is a misspelled name, not filler: typo match it ("most expensive charzard"), or say nothing matches ("zzzqq").
    const FILL = new Set(["expensive", "cheapest", "cheap", "lowest", "highest", "biggest", "worst", "value", "valued", "thing", "things", "stuff", "everything", "right", "now", "currently", "overall", "ever",
      "which", "would", "should", "could", "sell", "keep", "hold", "pull", "pulls", "hits", "mine", "owned", "collection", "inventory", "vault", "pile", "piles", "card's", "please", "tell", "about", "there",
      "rarest", "nicest", "coolest", "single", "singles", "items", "ones", "currently", "today", "market", "prices", "priced", "pricey", "dollar", "dollars", "grade", "grades", "graded", "condition", "deal", "deals", "item", "gain", "loss", "drop", "jump", "spike", "spikes", "loser", "losers", "winner", "winners", "gainer", "gainers", "movers", "mover", "risers", "fallers", "drops", "jumps", "flip", "flips", "buys", "purchase", "purchases", "sales", "gains", "losses", "profit", "profits", "returns", "investment", "investments", "performers", "performer",
      "average", "median", "mean", "total", "totals", "count", "newest", "latest", "oldest", "recent", "recently", "added", "came", "price", "worth", "much", "many", "number",
      "make", "made", "making", "earn", "earned", "earnings", "spend", "spent", "spending", "pay", "paying", "buying", "bring", "brought", "net", "gross", "revenue", "income", "fees", "fee", "shipping", "ship", "shipped",
      "additions", "addition", "adds", "arrivals", "arrived", "pickups", "pickup", "scans", "scanned", "anything", "show", "list", "come", "picked"]);
    const unknown = q.replace(/\$\s?\d[\d,.]*/g, " ").replace(/[?.!,]/g, " ").split(/\s+/).filter((w) => /^[a-z]{4,}$/.test(w) && !BASIC.has(w) && !FILL.has(w) && !PLANW.some(([re]) => re.test(w))
      && !CATW.some(([re]) => wb(re).test(w) || wb(re).test(q) && re.source.includes(w)) && !(f.catWords || []).includes(w) && !GRADERS.includes(w) && !extra.includes(w) && !has(sing(w)));   // R246: every name-step question, not only superlatives
    if (unknown.length) { f.words.push(...unknown); f.tests.push((i) => { const s = txt(i); return unknown.every((w) => wordHit(s, w)); }); }
  }
  // "cards from 151", "how many from Evolving Skies": whole words in the set or title (so "151" isn't "1510").
  const fromSet = !f.when && q.match(/\bfrom (?:the |my )?(.+?)(?: set)?(?:[?.!]|$)/)?.[1];
  if (fromSet && !/\b(move|put|send|take|switch)\b/.test(q) && !/\b(ebay|whatnot|market|paid|what|collection|pile|wheel|hold|pc|stack)\b/.test(fromSet)) {
    const sw = fromSet.split(/[^a-z0-9#.]+/).filter((w) => w && !["the", "my", "set", "a"].includes(w));
    if (sw.length) { f.setWords = sw; f.setQ = fromSet.replace(/\bset$/, "").trim().replace(/\b[a-z]/g, (c) => c.toUpperCase()) + (/\bset$/.test(fromSet) || /\bbase\b/.test(fromSet) ? " Set" : ""); f.tests.push((i) => { const s = `${i.set_name || ""} ${i.title || ""}`.toLowerCase(); return sw.every((w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.#]/g, "\\$&")}([^a-z0-9]|$)`).test(s)); }); }
  }
  return f;
}

// What a typo'd word was read as, from the words in your items ("charzard" -> "charizard"), so the answer can say so.
let lastFix = null;
function closestWord(w, all) {
  if (w.endsWith("s") && all.some((s) => s.includes(w.slice(0, -1)))) return w.slice(0, -1);
  const max = w.length >= 8 ? 2 : 1, seen = new Map();
  for (const s of all) for (const tok of s.split(/[^a-z0-9]+/)) if (tok.length >= 4 && typoDist(tok, w, max) <= max) seen.set(tok, (seen.get(tok) || 0) + 1);
  return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}
// "How much of my stuff isn't fully inventoried": what's blank, counted once per item.
function missingInfo(items) {
  const l = items.filter((i) => !i.owner && i.status === "in_hand"); if (!l.length) return null;
  const c = [["no cost", (i) => !(Number(i.cost_total) > 0)], ["no price", (i) => !(Number(i.market) > 0)], ["no cert number", (i) => i.grader && !i.cert], ["no grade", (i) => i.grader && !i.grade]], bad = l.filter((i) => c.some(([, f]) => f(i)));
  if (!bad.length) return { text: `All ${l.length} in hand have a cost and a price, and every slab has its cert and grade.` };
  return { text: `${bad.length} of ${l.length} in hand ${bad.length === 1 ? "is" : "are"} missing something: ${c.map(([t, f]) => [bad.filter(f).length, t]).filter(([n]) => n).map(([n, t]) => `${n} with ${t}`).join(", ")}.`, list: [...bad].sort((a, b) => val(b) - val(a)), action: { label: "Open Check-up", open: "checkup" } };
}
// "What's my overhead on each slab": what each one cost, dearest first.
function perItemCost(what, items) {
  const nm = what.replace(/\b(one|ones|item|items|thing|things|stuff|i have|i got|right now)\b/g, "").trim(), mine = items.filter((i) => !i.owner && i.status === "in_hand"), l = nm ? matchItems(nm, mine) : mine;
  if (!l.length) return null;   // not about items they have: the usual answer handles it
  const has = l.filter((i) => Number(i.cost_total) > 0).sort((a, b) => Number(b.cost_total) - Number(a.cost_total)), no = l.length - has.length, sum = has.reduce((a, i) => a + Number(i.cost_total), 0);
  if (!has.length) return { text: `No cost entered on ${l.length === 1 ? "that one" : `those ${l.length}`} yet.`, list: l.slice(0, 40) };
  if (l.length === 1) return { text: `${short(l[0].title)} cost you ${money(sum)}.`, list: l };
  return { text: `You paid ${money(sum)} for ${has.length}, about ${money(sum / has.length)} each: ${has.slice(0, 6).map((i) => `${short(i.title)} ${money(Number(i.cost_total))}`).join(", ")}${has.length > 6 ? `, and ${has.length - 6} more` : ""}.${no ? ` ${no} more ${no === 1 ? "has" : "have"} no cost entered.` : ""}`, list: has };
}
export function answer(question, items, now = new Date(), opts = {}) {
  lastFix = null;
  // Common typing/voice slips in the question words themselves ("hwo many", "waht's"), so the right answer path runs.
  question = String(question || "").replace(/\bhwo\b/gi, "how").replace(/\bwaht/gi, "what").replace(/\b(teh|hte)\b/gi, "the").replace(/\bmnay\b/gi, "many").replace(/\bmuhc\b/gi, "much").replace(/\bwroth\b/gi, "worth")
    .replace(/\b(trading|collectible|collectable|single|individual) cards?\b/gi, "cards").replace(/\bsingles\b/gi, "cards");   // R248: all the same as "cards"
  // R265: more phone typos, polite filler and number words.
  question = question.replace(/\b(it|them|they|those) al\b/gi, "$1 all").replace(/\bal (my|of|the)\b/gi, "all $1")
    .replace(/\bval[ue]+bl[e]?\b|\bvaluabe\b|\bvaluble\b|\bvalueable\b|\bvaulable\b/gi, "valuable").replace(/\bexpens[iu]ve\b|\bexpensice\b/gi, "expensive")
    .replace(/\bev[ae]?ry?th?i?n[g]?\b/gi, (m) => (/^every?thing$/i.test(m) ? m : "everything")).replace(/\bcheapist\b/gi, "cheapest")
    .replace(/^\s*(can|could|would) you (please |pls |plz )?/i, "").replace(/\b(please|pls|plz|thanks|thank you|thx)\b[.!?]*/gi, " ").replace(/\s{2,}/g, " ").trim();
  { const NW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, fifty: 50 };
    question = question.replace(/\b(top|best|biggest|cheapest|last|first|worst|lowest|highest) (one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|fifty)\b/gi, (m, a, w) => `${a} ${NW[w.toLowerCase()]}`); }
  // Said the way sellers say it.
  question = question.replace(/\bjap\b/gi, "japanese").replace(/\b(do i|do we|i|we) (still )?(have|got) (.+?) left\b/i, "$1 have $4").replace(/\bhow many (.+?) (?:are |do i have |have i got )?left\b/i, "how many $1");
  { const q1 = question.toLowerCase().replace(/[?.!]+$/, "").trim();
    if (!/\b(sets?|grad\w*|sold|listed|shows?|orders?|wheels?)\b/.test(q1) && /\b(isn'?t|isnt|not|aren'?t|arent|is ?n'?t) (all |fully |even )?(inventoried|logged|filled (in|out)|finished|complete)\b|\bwhat'?s? (is )?(incomplete|unfinished)\b|\b(half|partly) (inventoried|logged)\b/.test(q1)) { const c = missingInfo(items); if (c) return c; }
    const oh = q1.match(/\bover ?heads?\b (?:on|for|of|per)(?: (?:each|every|all|the|my|of|a|one))*\s+(.+)$/); if (oh) { const c = perItemCost(oh[1], items); if (c) return c; }
    const os = q1.match(/^(?:what(?:'?s| is| are|s)? )?(?:my |the )?(?:total )?over ?heads?(?: costs?)?( (?:this|last|in|for) .+)?$/); if (os) question = "how much did i spend" + (os[1] || "");
    const off = q1.match(/^(?:take|pull|get|move) (?:the |my )?(.+?) off (?:of )?hold$/); if (off) { const hit = matchItems(off[1], items).filter((i) => !i.owner && ["in_hand", "listed"].includes(i.status) && planOf(i) === "hold"), nm = hit.length === 1 ? short(hit[0].title) : off[1];
      return hit.length ? { text: `${hit.length === 1 ? `${nm} is` : `${hit.length} are`} on Hold. Where to? Say "move ${nm} to the wheel" or "move ${nm} to sell".`, list: hit.slice(0, 40) } : { text: `Nothing on Hold matches "${off[1]}".` }; }
    const sold = q1.match(/^(?:mark|i (?:just )?sold)\s+(?:the |my |a |an )?(.+?)(?: as)?(?: sold)?(?: (?:for|at) \$?(\d+(?:\.\d+)?)(?: ?(?:bucks|dollars))?)?$/); if (sold && (/ sold\b/.test(q1.replace(/^i (just )?sold/, "")) || (/^i (just )?sold/.test(q1) && sold[2]))) { const hit = matchItems(sold[1], items).filter((i) => !i.owner && ["in_hand", "listed"].includes(i.status));
      return hit.length ? { text: `Nothing changed yet. Tap ${hit.length === 1 ? "it" : "the right one"}, then Mark sold${sold[2] ? ` and type ${money(Number(sold[2]))}` : ""}.`, list: hit.slice(0, 40) } : /^mark/.test(q1) ? { text: `I found no "${sold[1]}" in hand to mark sold.` } : answerCore(question, items, now, opts); } }
  // R259: everyday ways to ask for the whole picture.
  { const q1 = question.toLowerCase().replace(/[?.!]+$/, "").trim();
    if (/^(show |open )?my collection$/.test(q1)) question = "in my collection";
    else if (/^(what'?s|what is|anything) (in|coming in) the mail$|^how many (packages|parcels|shipments)( (are )?coming)?$|^when (does|do|will) my (stuff|packages?|orders?) (arrive|get here|come)$|^(my )?(packages|parcels|shipments)$/.test(q1)) question = "what's coming in the mail";   // R264
    else if (/^(my )?(last|latest|recent|newest|most recent)( \d+)? (purchases?|buys?|pickups?|(things|items|stuff|cards) i (bought|got|picked up))$/.test(q1)) { opts = { ...opts, lastN: +(q1.match(/ (\d+) /)?.[1] || 0) || undefined }; question = "what did i buy last"; }   // R265, R266: keep the count
    else if (/^(do i have |are there |got |any |my )(any )?(doubles|repeats|copies|extra copies|two of anything|dupes?)$|^(repeats|extra copies)$/.test(q1)) question = "duplicates";   // R267
    else if (/^(slabs?|graded( cards)?) (vs\.?|versus|or|compared to|and) (raw|ungraded)( cards)?$|^(raw|ungraded)( cards)? (vs\.?|versus|or|compared to|and) (slabs?|graded( cards)?)$/.test(q1)) { opts = { ...opts, slabVsRaw: true }; question = "slabs vs raw"; }
    else if (/^what did i (pay|spend) the most (on|for)$|^what('?s| is| was) the most i (ever )?(paid|spent)( on anything)?$/.test(q1)) question = "biggest purchase";
    else if (/^(biggest|largest|most expensive|priciest|top( \d+)?) ([a-z0-9' ]+?) (purchases?|buys?)$/.test(q1) && !/^(biggest|largest|most expensive|priciest|top( \d+)?) (purchases?|buys?)$/.test(q1)) question = q1.replace(/^(biggest|largest|most expensive|priciest|top( \d+)?) ([a-z0-9' ]+?) (purchases?|buys?)$/, "$1 $4 $3");
    else if (/^what did i (overpay|over pay|pay too much) for$|^(where|what) (did|have) i overpa(y|id)( for| on)?$|^overpaid$/.test(q1)) question = "what am i losing money on";
    else if (/\bwheel spots?\b|\bspots? in (the |my )?wheel\b/.test(q1)) question = question.replace(/\bwheel spots?\b|\bspots? in (the |my )?wheel\b/i, "wheel pile");   // R263: "spots" fuzzed to "sports"
    else if (/^(the |my )?wheel( pile)?( value| worth| total)?$|^(what'?s|how much is) (the |my )?wheel( pile)? worth$/.test(q1)) question = "value of my wheel pile";
    else if (/^(show( me)?|list|give me|pull up|see)( all)?( (of )?my)? (?=(psa|cgc|bgs|beckett|sgc|tag|ace) ?\d)/.test(q1)) question = question.replace(/^\s*(show( me)?|list|give me|pull up|see)( all)?( (of )?my)? /i, "");   // R261: "show me PSA 9s" read "9s" as a name   // the app's "My collection" pile
    else if (/^(how big is|what'?s the size of|size of) (my )?(whole )?(collection|inventory|stash|stuff)$|^(show|list|give) (me )?(all|everything)( i (own|have))?$|^what (do|did) i (own|have)$|^(my )?(portfolio|collection|inventory|stash)( value| total| worth)?$|^what'?s my (portfolio|collection|stash)( worth)?$/.test(q1)) question = "what's it all worth";
    else if (/^(which|what) sets? (do i have|have i got|i have) (the )?most( of)?$|^(top|biggest|my top|my biggest) sets$|^how many (different )?sets( do i have| have i got)?$|^(most common|which|what) sets? (has|have) the most( cards| items)?$|^most common sets?$/.test(q1)) question = "set breakdown";   // R260: "set"/"sets" alone also searches titles
    else if (/^am i (making|losing) money( on (this|cards|my collection|it))?$|^am i (ahead|behind)$|^how am i doing$/.test(q1)) question = "am i up or down"; }
  // R255: a set named by a number: "151 cards" / "how many 151 slabs" → "cards from 151" (only when a saved set name has that number; not a grade, not a year).
  { const m = question.match(/\b(\d{2,4}) (cards?|slabs?|items?|packs?|booster box(?:es)?|boxes|box|etbs?)\b/i);
    if (m && +m[1] > 10 && !/^(19|20)\d\d$/.test(m[1]) && !/\bfrom \d/.test(question) && (items || []).some((i) => new RegExp(`\\b${m[1]}\\b`).test(String(i.set_name || ""))))
      question = question.replace(m[0], `${m[2]} from ${m[1]}`); }
  const r = answerCore(question, items, now, opts);
  // R268: "no price yet" rows can still show a dollar figure: that's the floor (least it's worth), not a sales price.
  if (r?.text && /with no price yet/.test(r.text) && r.list?.some((i) => i.market > 0 && i.comp_market == null)) r.text = r.text.replace(/\(\$([\d,.]+)\)/, "(floors $$$1)").replace(/, worth \$([\d,.]+)/, ", floors $$$1").replace(/[:.]\s*$/, (m) => `${m === ":" ? "." : m} Amounts are floors, not sales prices.`);
  // A plain plural ("charizards" → charizard, "pikachus", "boxes") needs no note; real typo fixes still say what was shown.
  const plural = (w, c) => w === c + "s" || w === c + "es" || (w.endsWith("ies") && w.slice(0, -3) + "y" === c);
  if (lastFix?.length) lastFix = lastFix.filter(([w, c]) => !plural(w, c));
  if (lastFix?.length && r?.text && r.list?.length) r.text = r.text.replace(/[:.]?$/, (m) => ` (showing ${lastFix.map(([w, c]) => `"${c}" for "${w}"`).join(", ")})${m}`);
  return r;
}
function answerCore(question, items, now = new Date(), opts = {}) {
  const q = String(question || "").toLowerCase().trim().replace(/\s+(?:sorted |ordered )?by (?:value|price|worth)\b/, "").replace(/\btens\b/g, "10s").replace(/\bnines\b/g, "9s").replace(/\beights\b/g, "8s");
  if (!q) return { text: "Ask me anything about your stuff." };
  if (/^(help|what can you do|\?)/.test(q)) return { text: HELP };
  // An exact SKU ("what is VD-0141", "show me vd 58") finds that item wherever it is, someone else's included.
  const skuM = q.match(/\bvd[- ]?0*(\d{1,5})\b/);
  if (skuM && !/\b(move|put|send|mark|set)\b/.test(q)) {
    const hit = items.find((i) => String(i.sku || "").toLowerCase().replace(/^vd-?0*/, "") === skuM[1]);
    if (!hit) return { text: `No item with SKU VD-${skuM[1].padStart(4, "0")}.` };
    const st = { in_hand: "in hand", listed: "listed", in_transit: "on the way", sold: "sold", cancelled: "cancelled", merged: "merged into another item" }[hit.status] || hit.status;
    const grade = [hit.grader, hit.grade].filter(Boolean).join(" ");
    const price = hit.status === "sold" && hit.sold_price ? `sold for ${money(hit.sold_price)}` : hit.market > 0 ? `worth ${money(hit.market)}` : "no price yet";
    return { text: `${hit.sku}: ${hit.title}${grade ? ` · ${grade}` : ""} · ${st}${hit.owner ? ` · ${hit.owner}'s` : ""} · ${price}.`, list: [hit] };
  }
  // R267: "slabs vs raw" - graded against raw singles.
  if (opts.slabVsRaw) {
    const mine = items.filter((i) => !i.owner && i.status === "in_hand"), v = (i) => (i.market > 0 ? i.market * Math.max(i.qty || 1, 1) : 0);
    const SEALW = /\b(booster box|box|packs?|etb|elite trainer|tin|bundle|case|collection)\b/i;
    const sl = mine.filter((i) => i.grader), raw = mine.filter((i) => !i.grader && !["sealed", "pack", "lot", "loose", "other"].includes(i.type ?? i.kind) && !["coins", "comics", "magazines", "toys", "movies"].includes(i.category) && !SEALW.test(i.title || ""));
    const sum = (L) => L.reduce((a, i) => a + v(i), 0), avg = (L) => { const p = L.filter((i) => i.market > 0); return p.length ? sum(p) / p.length : 0; };
    if (!sl.length && !raw.length) return { text: "No slabs or raw cards in hand yet." };
    return { text: `Slabs: ${sl.length} (${money(sum(sl))}, about ${money(avg(sl))} each). Raw cards: ${raw.length} (${money(sum(raw))}, about ${money(avg(raw))} each).` };
  }
  // Games: "pokemon vs one piece", "by game", "breakdown by category", "what games do I have".
  const GW = "pok[eé]mon|pkmn|one ?piece|yu-?gi-?oh|ygo|magic|mtg|lorcana|sports?( cards)?|coins?|comics?|video games?";
  if (/\b(by|per) (game|category|categories|type of item)\b|\b(game|category) (breakdown|split|mix)\b|\b(what|which) (games|categories)\b/.test(q) || new RegExp(`\\b(${GW})\\s+(vs\\.?|versus|or|and|compared to)\\s+(${GW})\\b`).test(q) && /\b(vs|versus|compared|how many|which|more)\b/.test(q)) {
    const mine = items.filter((i) => i.status === "in_hand" && !i.owner);
    const by = new Map(); for (const i of mine) { const g = gameOf(i), e = by.get(g) || { n: 0, v: 0 }; e.n++; e.v += val(i); by.set(g, e); }
    const rows = [...by.entries()].sort((a, b) => b[1].n - a[1].n);
    return { text: `${mine.length} in hand by game: ${rows.map(([g, e]) => `${g} ${e.n}${e.v > 0 ? ` (${money(Math.round(e.v))})` : ""}`).join(", ")}.` };
  }
  // Languages: "english vs japanese", "how many japanese vs english", "by language", "language breakdown".
  if (/\b(languages?|by language|language (breakdown|split))\b|\b(english|japanese|jp|chinese|korean)\s+(vs\.?|versus|or|and)\s+(english|japanese|jp|chinese|korean)\b/.test(q)) {
    const mine = items.filter((i) => i.status === "in_hand" && !i.owner);
    const by = new Map(); for (const i of mine) { const l = langOf(i), e = by.get(l) || { n: 0, v: 0 }; e.n++; e.v += val(i); by.set(l, e); }
    const rows = [...by.entries()].sort((a, b) => b[1].n - a[1].n);
    return { text: `${mine.length} in hand by language: ${rows.map(([l, e]) => `${l} ${e.n}${e.v > 0 ? ` (${money(Math.round(e.v))})` : ""}`).join(", ")}.` };
  }
  // Graders: "which grader do I have most", "grader breakdown", "PSA vs CGC" - counts of what's in hand (not someone else's).
  if (/\b(which|what) (grader|grading compan(y|ies)|compan(y|ies))\b|\bgraders?\b.*\b(most|breakdown|split|count|how many)\b|\b(by|per|each) grader\b|\bgrader breakdown\b|\b(psa|cgc|bgs|beckett|sgc) (vs|versus|or) (psa|cgc|bgs|beckett|sgc)\b/.test(q)) {
    const mine = items.filter((i) => i.status === "in_hand" && !i.owner);
    const by = new Map();
    for (const i of mine) { const g = String(i.grader || "").trim().toUpperCase(); if (!g) continue; const e = by.get(g) || { n: 0, v: 0 }; e.n += Math.max(i.qty || 1, 1); e.v += val(i); by.set(g, e); }
    if (!by.size) return { text: "Nothing graded in hand right now." };
    const top = [...by.entries()].sort((a, b) => b[1].n - a[1].n);
    const graded = top.reduce((a, [, e]) => a + e.n, 0), raw = mine.filter((i) => !i.grader).reduce((a, i) => a + Math.max(i.qty || 1, 1), 0);
    return { text: `${graded} graded in hand. Most: ${top.map(([g, e]) => `${g} ${e.n} (${money(Math.round(e.v))})`).join(", ")}. Plus ${raw} not graded (raw or sealed).` };
  }
  // "Which prices are stale / how old are my prices": same 30-day rule as Check-up's "Price over 30 days old".
  if (/\b(stale|old|outdated|out of date) prices?\b|\bhow (old|fresh|recent) (are|is) (my |the )?prices?\b|\bprices? (are |that are |getting )?(stale|old|out of date)\b|\b(refresh|update) (my |the )?prices\b/.test(q)) {
    const t0 = +now, at = (i) => Date.parse(i.comps?.at || i.received_at || i.created_at || "") || t0;
    const mine = items.filter((i) => !i.owner && ["in_hand", "listed"].includes(i.status) && i.market > 0 && !i.price_locked);
    const old = mine.filter((i) => t0 - at(i) > 30 * 864e5).sort((x, y) => at(x) - at(y));
    const days = (i) => Math.floor((t0 - at(i)) / 864e5);
    if (!old.length) { const o = [...mine].sort((x, y) => at(x) - at(y))[0];
      return { text: mine.length ? `All ${mine.length} prices are under 30 days old.${o && days(o) > 0 ? ` Oldest: ${short(o.title)}, ${days(o)} day${days(o) > 1 ? "s" : ""}.` : ""}` : "No priced items yet." }; }
    return { text: `${old.length} of ${mine.length} prices are over 30 days old (${money(old.reduce((s, i) => s + val(i), 0))}). Oldest: ${short(old[0].title)}, ${days(old[0])} days. Refresh them from Check-up before they go in a wheel or a listing.`,
             list: old.slice(0, 40), action: { label: "Open Check-up", open: "checkup" } };
  }
  // "Which prices need checking": same rule as the server's "Prices to double-check" list (failed second check, slab with no grade, no price yet).
  if (/\b(double[- ]?check|price (review|check)|(prices?|values?) (to|that|i should|i need to|need(s)? (to be )?)\s*(check|review|verif|look)|check (my |the )?prices|wrong prices?|bad prices?|prices? (look )?(wrong|off))/.test(q)) {
    const PRICED = ["tcg", "sports_cards", "video_games", "coins", "comics", "funko", "non_sports_cards"];
    const rv = items.filter((i) => !i.owner && !i.price_locked && !["sold", "cancelled", "merged"].includes(i.status)
      && ((i.price_check && !i.price_check.ok) || (i.type === "slab" && !i.grade) || (("comp_market" in i ? i.comp_market : i.market) == null && PRICED.includes(i.category))));
    if (!rv.length) return { text: "No automatic prices waiting to be double-checked." };
    const why = (i) => i.type === "slab" && !i.grade ? "slab with no grade" : ("comp_market" in i ? i.comp_market : i.market) == null ? "no price yet" : "match looks off";
    return { text: `${rv.length} price${rv.length > 1 ? "s" : ""} to double-check: ${rv.slice(0, 3).map((i) => `${String(i.title || "").slice(0, 40)} (${why(i)})`).join("; ")}. Tap Looks right or Fix price on each in Check-up.`,
      list: rv, action: { label: "Open Check-up", open: "checkup" } };
  }
  // Duplicates: Check-up's own rule (same cert twice, or same name/set/number/grade at one price), counted here.
  if (/\bdup(e|es|licates?|licated)\b|\bsame (card|item|cert) twice\b|\bentered twice\b/.test(q)) {
    const { dupCert, dupGroups } = findDupes(items.filter((i) => !i.owner && i.status === "in_hand"));
    const n = dupGroups.length, c = new Set(dupCert.map((i) => String(i.cert).replace(/\D/g, ""))).size;
    if (!n && !c) return { text: "No duplicates found: no cert number twice, and no identical copies at the same price.", action: { label: "Open Check-up", open: "checkup" } };
    const parts = [n && `${n} possible duplicate${n > 1 ? "s" : ""} (${dupGroups.reduce((s, g) => s + g.length, 0)} rows that could merge into ${n})`, c && `${c} cert number${c > 1 ? "s" : ""} entered twice`].filter(Boolean);
    return { text: `${parts.join(", plus ")}. Including ${[...new Set([...dupCert, ...dupGroups.map((g) => g[0])].map((i) => short(i.title)))].slice(0, 2).join(" and ")}. Merge keeps one row with a quantity; nothing is deleted.`,
             list: [...dupCert, ...dupGroups.flat()].slice(0, 40), action: { label: "Open Check-up", open: "checkup" } };
  }
  // Clean-up questions go to the free Check-up (dupes, missing photos/prices/certs/cost, old prices, under cost).
  if (/\b(check ?up|clean ?up|tidy|needs? (fixing|work|attention)|what('s| is) (wrong|missing|broken)|fix (my|the) (collection|inventory|stuff)|dup(e|es|licates?))\b/.test(q))
    return { text: "Check-up finds duplicates, missing photos, prices, certs and costs, old prices and items under cost. Free, no AI.", action: { label: "Open Check-up", open: "checkup" } };
  // "What grade is my Lugia" / "is my charizard graded": the grade of a card you own, not grading advice.
  const gq = q.match(/\b(?:what(?:'s| is)? (?:the )?grade (?:is|are|on|of|did i get on)?|what (?:is|are) (?:my |the )?(.+?) graded|is (?:my |the )?(.+?) graded)\s*(?:my |the )?(.*?)\??$/);
  if (gq) {
    const name = (gq[1] || gq[2] || gq[3] || "").replace(/\b(my|the|card|cards|slab|slabs)\b/g, " ").replace(/\s+/g, " ").trim();
    if (name && !/^(a|this|it|that|them|those)$/.test(name)) {
      const hit = invSearch(items, name), L = (items || []).filter((i) => ["in_hand", "listed", "in_transit"].includes(i.status) && !i.owner && hit(i)).sort((a, b) => val(b) - val(a));
      if (L.length) {
        const g = (i) => i.grader || i.grade ? [i.grader, i.grade].filter(Boolean).join(" ") : "raw (not graded)";
        return { text: L.length === 1 ? `${short(L[0].title)}: ${g(L[0])}.` : `${L.length} matching "${name}": ${L.slice(0, 4).map((i) => `${short(i.title)} ${g(i)}`).join("; ")}${L.length > 4 ? "…" : ""}`, list: L };
      }
    }
  }
  // Grading questions go to Grade picks (profit at your PSA fees for every raw card).
  if (/\b(what|which)\b.*\bgrad(e|ing)\b|\bworth grading\b|\bshould i (grade|send)\b|\bgrade picks?\b|\bbulk (batch|box|submission)\b/.test(q))
    return { text: "Grade picks ranks every raw card by what grading makes at your PSA fees (Bulk or Value), and tells you if you have enough for a Bulk box.", action: { label: "Open Grade picks", open: "gradepicks" } };
  const f = filters(q, now, { anySold: (items || []).some((i) => i.status === "sold"), items: items || [] });
  if (f.words.length) { const all = (items || []).map(txt); f.fuzzy = new Set(f.words.filter((w) => !all.some((s) => s.includes(w))));
    lastFix = [...f.fuzzy].map((w) => [w, w.length >= 5 ? closestWord(w, all) : null]).filter(([, c]) => c); }
  // Late packages: in transit 12+ days (same rule as Check-up), one line per order.
  // "My biggest losers" (no price-move words) means items worth less than I paid, not price movers.
  const LOSERQ = /\b(biggest|worst|my) losers?\b|\blosers? in my\b|\b(biggest|worst|largest) loss(es)?\b/;   // R239: "biggest loss" too
  // Price moves from the PC's daily price lists (the app passes them in as opts.movers; free, offline).
  if (/\b(went|gone|going|moved?) (up|down)\b|\b(movers?|gainers?|losers?|dropped|droppers?|rising|risers?|falling|fell|jumped|spiked)\b|\b(biggest|top|largest) (drops?|jumps?|spikes?)\b|\bprice (changes?|moves?)\b|\bwhat(.s| has)? moved\b|\bwhat('s| is| has)? (gone )?(up|down)\b/.test(q) && !LOSERQ.test(q)) {
    const mv = opts.movers; if (!mv) return { text: "Price moves come from the daily price lists on the PC. Open the app on the PC to see them." };
    const down = /\b(down|dropped|droppers?|losers?|falling|fell)\b/.test(q) && !/\bup\b/.test(q), both = !down && !/\b(up|gainers?|rising|risers?|jumped|spiked)\b/.test(q);
    const pick = (both ? [...mv.up, ...mv.down].sort((x, y) => Math.abs(y.change) - Math.abs(x.change)) : down ? mv.down : mv.up).filter((m) => Math.abs(m.change) >= 1);
    if (!pick.length) return { text: `Nothing ${both ? "moved" : down ? "dropped" : "went up"} $1 or more since ${niceDay(mv.since)}.` };
    const tot = pick.reduce((s, m) => s + m.change, 0), byId = new Map(items.map((i) => [i.id, i]));
    return { text: `${pick.length} item${pick.length === 1 ? "" : "s"} ${both ? "moved" : down ? "dropped" : "went up"} since ${niceDay(mv.since)} (${tot >= 0 ? "+" : "−"}${money(Math.abs(tot))} in all), biggest first. Saved prices aren't changed.`,
      list: pick.slice(0, 15).map((m) => byId.get(m.id)).filter(Boolean) };
  }
  if (/\b(late|overdue|(has ?n[o']?t|never|not yet) (arrived|come|shown up|showed up)|stuck)\b|\b(packages?|orders?) (late|overdue|stuck)\b|where('s| is| are) my (packages?|orders?)/.test(q)) {
    const late = items.filter((i) => !i.owner && i.status === "in_transit" && now - Date.parse(i.created_at || now) > 12 * 864e5);
    if (!late.length) return { text: "Nothing late. Everything in transit is under 12 days." };
    const orders = new Set(late.map((i) => i.order_no || i.id)).size;
    return { text: `${orders} order${orders === 1 ? "" : "s"} in transit 12+ days (${late.length} item${late.length === 1 ? "" : "s"}, ${money(late.reduce((s, i) => s + val(i), 0))}). Check tracking; if it's past the delivery date, open an "item didn't arrive" request.`, list: late };
  }
  // "what's Chantel's" / "how much is Chantel's stuff worth": items someone else owns, by the name on them.
  const owners = [...new Set(items.filter((i) => i.owner).map((i) => i.owner))];
  const ownerQ = owners.find((o) => new RegExp(`\\b${o.toLowerCase().replace(/[^a-z0-9 ]/g, "")}('?s)?\\b`).test(q.replace(/[’']/g, "'").replace(/'s\b/g, "s")));
  if (ownerQ) {
    const on = ownerQ.toLowerCase(), skip = new Set([on, on + "s", "s", "stuff", "things", "items", "item", "cards", "card", "collection", "worth", "value", "have", "has", "whats", "what",
      "is", "are", "how", "much", "many", "does", "do", "my", "the", "of", "in", "hand", "total", "show", "me", "list", "all", "her", "his", "their", "here", "a", "an", "for", "s", "which", "whose", "belong", "belongs", "to", "own", "owns", "that", "with", "any", "see"]);
    const want = q.replace(/[’']/g, "").split(/[^a-z0-9#.]+/).filter((w) => w.length > 1 && !skip.has(w));
    const theirs = items.filter((i) => i.owner === ownerQ && i.status !== "sold" && want.every((w) => `${i.title} ${i.set_name || ""} ${i.category || ""} ${i.type || ""} ${i.grader || ""}`.toLowerCase().includes(w.replace(/s$/, ""))));   // "chantels coins" matches category "coins"
    const tw = theirs.reduce((a, i) => a + val(i), 0);
    return theirs.length ? { text: `${ownerQ} has ${theirs.length} item${theirs.length === 1 ? "" : "s"} here${tw > 0 ? `, worth ${money(tw)}` : /worth|value|how much/.test(q) ? " (no prices on them yet)" : ""}. They're not counted in your totals.`, list: theirs.slice(0, 40) }
      : { text: `Nothing of ${ownerQ}'s matches that.` };
  }
  const status = f.status || (/\ball\b.*\b(ever|including sold)\b/.test(q) ? null : "in_hand");
  let list = items.filter((i) => !i.owner && (!status || i.status === status || (status === "in_hand" && i.status === "listed")));
  // Personal collection stays out of business answers (like the Inventory totals) unless the question is about it.
  // Also keeps "move all coins to the wheel" from sweeping up keepers. Collector accounts: everything is theirs, keep it all.
  let pcLeftOut = 0;
  const mvq = q.match(/\b(?:move|put|send|mark|set)\b(.+?)\b(?:to|in|into|as)\b/)?.[1];
  const named = f.words.length || (mvq && filters(mvq).words.length);   // a named item ("find my Keeper Coin") is found wherever it is
  if (!opts.collector && !named && !PLANW[0][0].test(q)) { const before = list.length; list = list.filter((i) => planOf(i) !== "pc"); pcLeftOut = before - list.length; }
  const pcNote = pcLeftOut ? ` Not counting ${pcLeftOut} in your personal collection.` : "";
  // Organizing: "move my coins to my collection", "put all raw pokemon in the wheel"
  // "to/into/as" names the destination; "in" only when there's no "to" ("put raw pokemon in the wheel"),
  // so "move coins in my collection to hold" moves from the collection to Hold.
  const mv = q.match(/\b(move|put|send|mark|set)\b(.+)\b(to|into|as)\b\s*(?:the |my )?(.+)$/) || q.match(/\b(move|put|send|mark|set)\b(.+?)\b(in)\b\s*(?:the |my )?(.+)$/);
  if (mv) {
    const target = PLANW.find(([re]) => re.test(mv[4]))?.[1];
    if (!target) return { text: "Move them where? Say: my collection, hold, grade, sell or wheel." };
    const sub = filters(mv[2]);
    const from = PLANW.find(([re]) => new RegExp(`\\b(in|from) (the |my )?${re.source}`).test(mv[2]))?.[1];   // "coins in my collection"
    if (from) sub.tests.push((i) => planOf(i) === from);
    // A card name ("move the lugia to hold", "put my dark blastoise in the wheel"): match it like search does.
    if (!sub.tests.length) {   // no filter words matched, so what's left is a name
      const nameWords = mv[2].split(/[^a-z0-9#.]+/).filter((w) => w && !/^(all|my|the|a|an|these|those|this|that|it|them|cards?|items?|stuff|of|from|in|over|over to)$/.test(w));
      if (nameWords.length) sub.tests.push(invSearch(list, nameWords.join(" ")));
    }
    const pick = list.filter((i) => sub.tests.every((t) => t(i)) && planOf(i) !== target);
    if (!sub.tests.length) return { text: "Which items? e.g. \"move my coins to my collection\" or \"move raw Pokémon under $5 to the wheel\"." };
    const name = { pc: "My collection", hold: "Hold", grade: "Grade", sell: "Sell single", wheel: "Wheel" }[target];
    if (!pick.length) { const there = list.filter((i) => sub.tests.every((t) => t(i))).length;
      return { text: there ? `${there === 1 ? "That one is" : `All ${there} matching are`} already in ${name}.` : "I found no match for that. Try the name as it's saved, or a filter like \"raw Pokémon under $5\"." }; }
    return { text: `${pick.length} item${pick.length > 1 ? "s" : ""} (${money(pick.reduce((a, i) => a + val(i), 0))}) will move to ${name}.`, list: pick,
             action: { label: `Move ${pick.length} to ${name}`, ids: pick.map((i) => i.id), plan: target } };
  }
  // "what should I sell" / "sell pile" / "what's in my wheel pile" -> that pile (the plan set on each item).
  let planHit = null;
  // Pile wording: "what should I sell/list", "ready to list" -> sell pile; "on hold" -> hold; "on/for the wheel" -> wheel.
  const pq = /\bwhat (should|can|do) i (sell|list)\b|\bready to (sell|list)\b|\bwhat to list\b|\bto list\b/.test(q) ? "in my sell"
    : q.replace(/\b(sell|wheel|hold)\s+(pile|list|stack)\b/, "in my $1").replace(/\b(?:on|put on) hold\b/, "in my hold").replace(/\b(?:on|for|in) (?:the |my )?wheels?\b/, "in my wheel");
  for (const [re, plan] of PLANW) if (new RegExp(`\\bin (the |my )?(?:${re.source})`).test(pq)) { list = list.filter((i) => planOf(i) === plan); planHit = plan; break; }
  const planLabel = planHit && { pc: "My collection", hold: "hold", grade: "grade", sell: "sell", wheel: "wheel" }[planHit];
  if (planHit && !list.length && !f.tests.length) return { text: planHit === "pc" ? "Nothing in My collection right now. Move keepers there from an item's page." : `Nothing in your ${planLabel} pile right now. Set an item's plan from its page.` };
  if (planHit && !f.tests.length && !/how many|count|number of|worth|value|total/.test(q)) {
    const label = planLabel;
    const pw = list.reduce((s, i) => s + val(i), 0);
    return list.length ? { text: `${list.length} in ${planHit === "pc" ? "My collection" : `your ${label} pile`}${pw > 0 ? `, worth ${money(pw)}` : ""}, most valuable first:`, list: [...list].sort((x, y) => val(y) - val(x)).slice(0, 40) }
      : { text: "Nothing there right now." };
  }
  list = list.filter((i) => f.tests.every((t) => t(i)));
  const nT = f.tests.length - (f.when ? 1 : 0);
  const what = (planHit ? (planHit === "pc" ? "in My collection" : `in your ${planHit} pile`) + (f.tests.length ? " matching" : "") : f.status ? f.status.replace("_", " ") : f.pic && nT === 1 ? f.pic : f.chan && nT === 1 ? f.chan : f.gradeL && (!f.pic || f.gradeP) && !f.chan && nT === f.gradeN ? f.gradeL[1] : nT ? (f.chan ? `${f.chan} matching` : "matching") : f.when ? "" : "in hand")
    ;   // R254: the date filter isn't a "matching" filter: "202 cards that came in this month"
  // Sales add up what they sold for (fall back to market when no sale price was saved).
  const n = list.reduce((a, i) => a + (i.qty || 1), 0), total = list.reduce((a, i) => a + (f.status === "sold" && Number(i.sold_price) > 0 ? Number(i.sold_price) : val(i)), 0);
  const paid = list.reduce((a, i) => a + (Number(i.cost_total) || 0), 0);

  // Shaky prices: thin (2-4 sales) or guessed, biggest value first. Same rule as the item sheet line.
  if (/\b(shaky|thin|guess(ed|es)?|trust|unreliable|confiden(ce|t)|reliable)\b/.test(q) && /\bprices?\b|\bvalues?\b|\btrust\b/.test(q)) {
    const sh = list.filter((i) => i.market > 0 && !i.price_locked && ["thin", "guess"].includes(priceConfidence(i).level)).sort((a, b) => val(b) - val(a));
    if (!sh.length) return { text: "Every price has solid sales behind it." };
    return { text: `${sh.length} item${sh.length > 1 ? "s" : ""} (${money(sh.reduce((a, i) => a + val(i), 0))}) priced off a few sales or a guess, biggest first. Check real solds before they go in a wheel or a listing.`, list: sh.slice(0, 40) };
  }
  // Sets: "what sets do I have the most of", "top sets", "set breakdown" - grouped by saved set name.
  if (/\bsets?\b.*\b(most|biggest|top|breakdown|count)\b|\b(most|top|biggest)\b.*\bsets?\b|\bwhat sets\b|\bwhich sets\b/.test(q) && !f.setWords) {
    const by = new Map();
    for (const i of list) { const s = String(i.set_name || "").trim(); if (!s) continue; const k = s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const e = by.get(k) || { name: s, n: 0, v: 0 }; e.n += i.qty || 1; e.v += val(i); by.set(k, e); }
    const top = [...by.values()].sort((a, b) => b.n - a.n || b.v - a.v).slice(0, 8);
    if (!top.length) return { text: "No set names saved on those yet." };
    return { text: `${by.size} set${by.size === 1 ? "" : "s"}. Most items: ${top.map((e) => `${e.name} ${e.n}${e.v > 0 ? ` (${money(Math.round(e.v))})` : ""}`).join(", ")}.` };
  }
  // R244: grade breakdown: "what grades do I have", "grade breakdown", "slabs by grade", "what graders".
  if (/\b(what|which) (grades?|graders?)\b|\bgrades? do i have\b|\bgrade (breakdown|spread|counts?|distribution)\b|\bby grade\b|\bgraders? breakdown\b/.test(q)) {
    const sl = list.filter((i) => i.grader), byG = new Map(), byGr = new Map();
    for (const i of sl) { const g = String(i.grader).toUpperCase().replace("BECKETT", "BGS"), gr = String(i.grade || "").trim(), n = i.qty || 1;
      byG.set(g, (byG.get(g) || 0) + n); if (!gr) continue; const k = `${g} ${gr}`, e = byGr.get(k) || { k, n: 0, v: 0 }; e.n += n; e.v += val(i); byGr.set(k, e); }
    if (!sl.length) return { text: "No graded slabs in hand yet." };
    const total = [...byG.values()].reduce((a, b) => a + b, 0), top = [...byGr.values()].sort((a, b) => b.n - a.n || b.v - a.v).slice(0, 8);
    return { text: `${total} slab${total === 1 ? "" : "s"}: ${[...byG].sort((a, b) => b[1] - a[1]).map(([g, n]) => `${g} ${n}`).join(", ")}.${top.length ? ` Most common: ${top.map((e) => `${e.k} ×${e.n}${e.v > 0 ? ` (${money(Math.round(e.v))})` : ""}`).join(", ")}.` : ""}` };
  }
  const nmQ = f.words.length ? ` matching "${f.words.join(" ")}"` : "";   // R227: '2 items matching "lugia" worth $10 more than you paid'
  // Winners: worth more than you paid, biggest gain first (items with both a cost and a price).
  if (/\b(more than (i |what i )?paid|over (what i |i )?paid|(up|ahead) on|making money on|in profit|gone up from what i paid|winners?|(biggest|best|top|largest) gains?)\b/.test(q)) {   // R239: "biggest gain"
    const win = list.filter((i) => Number(i.cost_total) > 0 && i.market > 0 && val(i) > i.cost_total)
      .sort((a, b) => (val(b) - b.cost_total) - (val(a) - a.cost_total));
    if (!win.length) return { text: `Nothing${nmQ} with a cost is worth more than you paid yet.` };
    const up = win.reduce((a, i) => a + val(i) - i.cost_total, 0);
    return { text: `${win.length} item${win.length > 1 ? "s" : ""}${nmQ} worth ${money(Math.round(up))} more than you paid${win.length > 1 ? ", biggest gain first" : ""}:`, list: win };
  }
  // Losers: same rule as Check-up "Worth less than you paid" (20%+ and $5+ under cost).
  if ((/\b(losing|lost|loss(es)?|under ?water|under cost|less than (i )?paid|down on|red)\b/.test(q) || LOSERQ.test(q)) && !/\bprofit\b/.test(q)) {
    const lose = list.filter((i) => planOf(i) !== "pc" && Number(i.cost_total) > 0 && i.market > 0 && val(i) < 0.8 * i.cost_total && i.cost_total - val(i) >= 5)
      .sort((a, b) => (b.cost_total - val(b)) - (a.cost_total - val(a)));
    if (!lose.length) return { text: "Nothing is 20% or more under what you paid. Nice." };
    const gap = lose.reduce((a, i) => a + i.cost_total - val(i), 0);
    return { text: `${lose.length} item${lose.length > 1 ? "s" : ""}${nmQ} worth ${money(Math.round(gap))} less than you paid${lose.length > 1 ? ", biggest gap first" : ""}: ${lose.slice(0, 3).map((i) => `${short(i.title)} paid ${money(i.cost_total)} → ${money(val(i))}`).join("; ")}. A huge gap is often a wrong price match: open it and fix the match.`, list: lose.slice(0, 40) };
  }
  // "rarest card / lowest pop": fewest graded at that grade, from saved pop numbers; without any, say so and show the top value instead of guessing.
  if (/\brarest\b|\blowest pop(ulation)?\b|\bpop (is )?lowest\b|\bsmallest pop\b/.test(q)) {
    const popOf = (i) => { const p = i.pop; if (p == null) return null; if (typeof p === "number") return p; return Number(p.at_grade ?? p.grade ?? p.count ?? p.pop ?? p.total) || null; };
    const withPop = list.filter((i) => popOf(i) > 0).sort((a, b) => popOf(a) - popOf(b)).slice(0, 10);
    if (withPop.length) return { text: `Rarest by pop: ${short(withPop[0].title)} ${[withPop[0].grader, withPop[0].grade].filter(Boolean).join(" ")}, only ${popOf(withPop[0])} graded at that grade. The ${withPop.length} lowest pops:`, list: withPop };
    const top = [...list].filter((i) => i.market > 0).sort((a, b) => b.market - a.market).slice(0, 5);
    return { text: `Pop numbers aren't saved on your items yet, so I can't rank rarity. Your top value instead:`, list: top.length ? top : undefined };
  }
  // "best/cheapest ... card": a card, not a booster box or pack (counts like "how many cards" stay as they are).
  // R216: when nothing of yours matches but a collector's items do (e.g. all the coins are Chantel's), say so instead of "No priced items match".
  const theirsNote = () => { if (list.length) return null; const th = items.filter((i) => i.owner && i.status !== "sold" && f.tests.length && f.tests.every((t) => t(i)));
    if (!th.length) return null; const who = [...new Set(th.map((i) => i.owner))].join(" / "), pr = th.filter((i) => i.market > 0).sort((a, b) => b.market - a.market);
    return { text: `None of yours in hand. ${th.length} belong${th.length === 1 ? "s" : ""} to ${who}${pr.length ? `; the top one is ${short(pr[0].title)} at ${money(pr[0].market)}` : ""}.`, list: th.length <= 15 ? (pr.length ? [...pr, ...th.filter((i) => !(i.market > 0))] : th) : undefined }; };
  const nmQ0 = () => (f.words.length ? ` matching "${f.words.join(" ")}"` : "");
  // R264: "biggest purchase", "what did I pay the most for" - ranked by what you paid, not by price.
  if (/\b(biggest|largest|most expensive|priciest|top) (\d+ )?(purchases?|buys?|pickups?)\b|\b(paid|spent) the most (for|on)\b|\bmost i (ever )?(paid|spent)\b/.test(q) && !f.saleSup) {
    const costOf = (i) => Number(i.cost_total) || (Number(i.cost) || 0) * Math.max(Number(i.qty) || 1, 1);
    const rows = list.filter((i) => costOf(i) > 0).sort((a, b) => costOf(b) - costOf(a));
    if (!rows.length) return { text: `No costs entered${nmQ0()} yet. Add what you paid on an item's page.` };
    const s0 = rows[0], mk = (i) => (i.market > 0 ? `, worth ${money(i.market)} now` : "");
    const nTop = Math.min(+(q.match(/\btop (\d+)/)?.[1] || 10), 40, rows.length);
    return { text: `Biggest purchase${nmQ0()}: ${short(s0.title)}, paid ${money(costOf(s0))}${mk(s0)}.${rows.length > 1 ? ` Top ${nTop} by what you paid:` : ""}`, list: rows.slice(0, nTop) };
  }
  if (f.saleSup) {
    const where = `${f.chan ? " " + f.chan : ""}${f.when ? " " + f.when : ""}`;
    if (!list.length) return { text: `No sales recorded${where}. Mark an item sold from its page and it shows up here.` };
    const costOf = (i) => Number(i.cost_total) || (Number(i.cost) || 0) * Math.max(Number(i.qty) || 1, 1);
    const prof = (i) => Number(i.sold_price) - (Number(i.fees) || 0) - (Number(i.ship_cost) || 0) - costOf(i);
    const byP = /^profit/.test(f.saleSup), rows = list.filter((i) => Number(i.sold_price) > 0 && (!byP || costOf(i) > 0));
    if (!rows.length) return { text: byP ? "None of your sales have a cost entered, so I can't rank profit. Add what you paid on each." : `No sale prices saved${where} yet.` };
    const key = byP ? prof : (i) => Number(i.sold_price), up = f.saleSup === "low" || f.saleSup === "profit-low";
    rows.sort((a, b) => (up ? key(a) - key(b) : key(b) - key(a)));
    const s0 = rows[0], v0 = key(s0);
    return { text: `${byP ? (up ? "Least profitable" : "Most profitable") : up ? "Smallest" : "Biggest"} sale${where}: ${short(s0.title)} ${byP ? `${v0 >= 0 ? "made" : "lost"} ${money(Math.abs(v0))}` : `for ${money(v0)}`}.${rows.length > 1 ? ` Top ${Math.min(rows.length, 10)}:` : ""}`, list: rows.slice(0, 10) };
  }
  const SEALEDISH = (i) => ["sealed", "pack"].includes(i.type ?? i.kind) || !i.grader && /\b(booster box|box|packs?|etb|elite trainer|tin|bundle|case)\b/i.test(i.title || "");
  if (/\bcards?\b/.test(q) && !/\bcard (game|shop)\b|\bboxe?s?\b|\bpacks?\b|\bsealed\b/.test(q) && /most (valuable|expensive)|best|top|biggest|highest|cheapest|least valuable|lowest|\bworst\b/.test(q)) list = list.filter((i) => !SEALEDISH(i));
  // R245: "lowest grade slab", "highest graded card", "worst grades": sort slabs by the grade number, not by price.
  const byGradeQ = q.match(/\b(lowest|highest|best|worst|top|low|high)(?:est)? (?:grades?d?|graded)\b|\b(lowest|highest|worst|best) grades?\b/);
  if (byGradeQ) {
    const gn = (i) => { const m = String(i.grade || "").match(/\d+(\.\d+)?/); return m ? Number(m[0]) : NaN; };
    const low = /low|worst/.test(byGradeQ[0]), sl = list.filter((i) => i.grader && !isNaN(gn(i)))
      .sort((a, b) => (low ? gn(a) - gn(b) : gn(b) - gn(a)) || (Number(b.market) || 0) - (Number(a.market) || 0)).slice(0, 10);
    if (!sl.length) return { text: "No graded slabs with a grade saved match that." };
    const g0s = `${String(sl[0].grader).toUpperCase()} ${sl[0].grade}`;
    return { text: `${low ? "Lowest" : "Highest"} grade${nmQ0()}: ${short(sl[0].title)} at ${g0s}${sl[0].market > 0 ? ` (${money(sl[0].market)})` : ""}. ${sl.length > 1 ? `The ${sl.length} ${low ? "lowest" : "highest"}:` : ""}`.trim(), list: sl };
  }
  if (/most (valuable|expensive)|best|top|biggest|highest|worth (the )?most|most worth/.test(q)) {
    const k = Number(q.match(/top\s*(\d+)/)?.[1]) || (/\bmost\b|best\b/.test(q) && !/top/.test(q) ? 1 : 5);
    const top = [...list].filter((i) => i.market > 0).sort((a, b) => b.market - a.market).slice(0, Math.min(k, 25));
    if (!top.length) return theirsNote() || { text: f.words.length ? `No priced items match "${f.words.join(" ")}".` : "No priced items match that." };
    return { text: k === 1 ? `Your most valuable: ${top[0].title} at ${money(top[0].market)}.` : `Top ${top.length} by market value:`, list: top };
  }
  if (/cheapest|least (valuable|expensive)|lowest|\bworst\b/.test(q)) {
    const k = Number(q.match(/(?:bottom|cheapest|lowest)\s*(\d+)|(\d+)\s*(?:cheapest|lowest)/)?.slice(1).find(Boolean)) || 10;
    const low = [...list].filter((i) => i.market > 0).sort((a, b) => a.market - b.market).slice(0, Math.min(k, 40));
    if (!low.length) return theirsNote() || { text: "No priced items match that." };
    return { text: `Cheapest: ${short(low[0].title)}${low[0].grader ? ` ${[low[0].grader, low[0].grade].filter(Boolean).join(" ")}` : ""} at ${money(low[0].market)}.${low.length > 1 ? ` The ${low.length} lowest:` : ""}`, list: low };
  }
  // Newest = the last things that came in.
  // R234: "what came in recently", "recently added", "recent additions", "what's new", "show recent" too.
  const recentQ = /\b(came in|come in|added|add|got|get|bought|buy|scanned|scan|arrived|picked up)\b.*\brecent(ly)?\b|\brecent(ly)? (added|additions?|adds|pickups?|buys|purchases|scans|arrivals|stuff|items|cards|ones)\b|^(show |list |see )?(me )?(my )?recent(s| ones)?$|\bwhat'?s new\b|\banything new\b|\bnew (arrivals|additions|adds|stuff)\b/.test(q);
  if (recentQ || /\b(newest|latest|most recent(ly)?|last (thing|things|item|items|card|cards|one|ones) (i )?(got|added|bought|scanned))\b/.test(q) || (/\b(bought|buy|got|added|scanned|picked up|pick up)\s+(last|most recently|recently)\b|\blast (purchase|buy|pickup|pick-up)s?\b|\bwhat did i just (buy|get|add|scan)\b/.test(q) && !/\blast (week|month|year|night|\d+ days?)\b/.test(q))) {
    const nw = [...list].filter((i) => dayOf(i)).sort((a, b) => String(b.created_at || dayOf(b)).localeCompare(String(a.created_at || dayOf(a)))).slice(0, Math.min(opts.lastN || 10, 40));   // R266: "last 3 purchases" shows 3
    return nw.length ? { text: `Latest${opts.lastN ? ` ${nw.length}` : ""} to come in (newest ${niceDay(dayOf(nw[0]))}):`, list: nw } : { text: "No dates on those yet." };
  }
  // "Sitting the longest" = in stock longest (by the day it came in). Checked before "oldest", which means the item's year.
  if (/sitting|longest|been here|stale (stock|inventory)|not moving/.test(q)) {
    const old = [...list].filter((i) => dayOf(i)).sort((a, b) => dayOf(a).localeCompare(dayOf(b))).slice(0, 10);
    return old.length ? { text: `In stock the longest (since ${niceDay(dayOf(old[0]))}):`, list: old } : { text: "No dates on those yet." };
  }
  if (/\boldest\b|most vintage|earliest/.test(q)) {
    const yr = (i) => Number(String(i.year || "").match(/\b(1[6-9]\d\d|20\d\d)\b/)?.[1]) || 0;
    const old = [...list].filter(yr).sort((a, b) => yr(a) - yr(b)).slice(0, 10);
    return old.length ? { text: `Oldest by year: ${short(old[0].title)} (${yr(old[0])}).`, list: old } : { text: "None of those have a year saved." };
  }
  if (/\b(average|avg|mean|median|typical)\b/.test(q)) {
    // "average price paid / average cost": what you paid per piece, over items with a cost entered.
    if (/\b(paid|pay|cost|costs|spent|spend|bought|buy)\b/.test(q)) {
      const cs = list.filter((i) => Number(i.cost) > 0).map((i) => Number(i.cost)).sort((a, b) => a - b);
      if (!cs.length) return { text: "No costs entered yet for those. Add what you paid on an item's page." };
      const ca = cs.reduce((a, v) => a + v, 0) / cs.length, cm = cs.length % 2 ? cs[(cs.length - 1) / 2] : (cs[cs.length / 2 - 1] + cs[cs.length / 2]) / 2;
      const none = list.length - cs.length;
      return { text: `You paid ${money(ca)} on average, median ${money(cm)}, across ${cs.length} item${cs.length === 1 ? "" : "s"} with a cost${none ? ` (${none} with no cost entered left out)` : ""}.` };
    }
    const vals = list.filter((i) => i.market > 0).map((i) => Number(i.market)).sort((a, b) => a - b);
    if (!vals.length) return theirsNote() || { text: "No priced items match that." };
    const avg = vals.reduce((a, v) => a + v, 0) / vals.length, mid = vals.length % 2 ? vals[(vals.length - 1) / 2] : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2;
    const skip = list.length - vals.length;
    return { text: `Average ${money(avg)}, median ${money(mid)} across ${vals.length} priced item${vals.length === 1 ? "" : "s"}${skip ? ` (${skip} with no price left out)` : ""}. The median is the middle one: a few big cards don't drag it up.` };
  }
  if (f.realized) {
    const where = `${f.chan ? " " + f.chan : ""}${f.when ? " " + f.when : ""}`;
    if (!list.length) return { text: `No sales recorded${where}. Mark an item sold from its page and it shows up here.` };
    const costOf = (i) => Number(i.cost_total) || (Number(i.cost) || 0) * Math.max(Number(i.qty) || 1, 1);
    const done = list.filter((i) => costOf(i) > 0 && Number(i.sold_price) > 0);
    const gross = list.reduce((a, i) => a + (Number(i.sold_price) || 0), 0);
    if (!done.length) return { text: `${list.length} sold${where} for ${money(gross)}, but none have a cost entered, so I can't count profit. Add what you paid on each.`, list: list.slice(0, 15) };
    const net = done.reduce((a, i) => a + Number(i.sold_price) - (Number(i.fees) || 0) - (Number(i.ship_cost) || 0) - costOf(i), 0), skip = list.length - done.length;
    return { text: `${net >= 0 ? "Made" : "Lost"} ${money(Math.abs(net))} on ${done.length} sale${done.length === 1 ? "" : "s"}${where} (sold for ${money(done.reduce((a, i) => a + Number(i.sold_price), 0))}, after fees, shipping and what you paid)${skip ? `. ${skip} more sold with no cost entered, left out` : ""}.`, list: list.slice(0, 15) };
  }
  if (f.noCost) {
    if (!list.length) return { text: "Every item here has a cost entered." };
    return { text: `${n} item${n === 1 ? "" : "s"} with no cost entered${total > 0 ? ` (worth ${money(total)})` : ""}, most valuable first. Profit leaves these out until you add what you paid:`,
      list: [...list].sort((a, b) => val(b) - val(a)) };
  }
  if (HYPO.test(q) || /profit|up or down|gain|made|paid|\bpay\b|spen[dt]|cost|\bam i (up|down)\b|\b(are we|we) (up|down)\b|\bin the (green|black)\b|\b(net|roi|return)\b/.test(q)) {
    const tag = (f.words.length ? ` matching "${f.words.join(" ")}"` : "") + (f.when ? ` that came in ${f.when}` : "");   // R226: "for 6 items matching "lugia""
    if (!n && f.when) return { text: `Nothing${f.words.length ? ` matching "${f.words.join(" ")}"` : ""} came in ${f.when}.` };
    if (!paid) return { text: `No costs entered for ${n === 1 ? "that item" : `those ${n} items`}${tag} yet, so I can't ${/\bsp(e|a)nt?d?\b|spend/.test(q) ? "say what you spent" : "count profit"}. Worth ${money(total)}.` };
    // Profit only means something on items with a cost: comparing all value to part of the cost would overstate it.
    const costed = list.filter((i) => Number(i.cost_total) > 0), cw = costed.reduce((a, i) => a + (Number(i.market) || 0) * Math.max(Number(i.qty) || 1, 1), 0);
    const priced = costed.filter((i) => Number(i.market) > 0), pp = priced.reduce((a, i) => a + Number(i.cost_total), 0), pw = priced.reduce((a, i) => a + Number(i.market) * Math.max(Number(i.qty) || 1, 1), 0);
    const d = pw - pp, skip = list.length - priced.length;
    if (!priced.length) return { text: `${n} item${n === 1 ? "" : "s"}${tag}: paid ${money(paid)}, but none of the ones with a cost have a price yet. Worth ${money(total)} in all.` };
    // "total cost / how much have I spent": lead with everything paid (items with a cost but no price count too), then the paper line.
    const spendQ = /\b(spen[dt]|paid|pay|cost|costs)\b/.test(q) && !/profit|up or down|gain|made|\bam i (up|down)\b|\b(net|roi|return)\b|\bin the (green|black)\b/.test(q) && !HYPO.test(q);
    if (spendQ) { const nc = list.length - costed.length;
      return { text: `You paid ${money(paid)} for ${costed.length} item${costed.length === 1 ? "" : "s"}${tag}${nc ? ` (${nc} more with no cost entered)` : ""}. ${priced.length === costed.length ? `${costed.length === 1 ? "It's" : "They're"} worth ${money(pw)} now` : `The ${priced.length} with a price ${priced.length === 1 ? "is" : "are"} worth ${money(pw)}`}: ${d >= 0 ? "up" : "down"} ${money(Math.abs(d))} on paper${pp ? ` (${d >= 0 ? "+" : "−"}${Math.round(Math.abs(d) / pp * 100)}%)` : ""}.`, list: (f.when || f.costRange) && list.length <= 40 ? [...list].sort((a, b) => (Number(b.cost) || 0) - (Number(a.cost) || 0)) : undefined }; }
    return { text: `${priced.length} item${priced.length === 1 ? "" : "s"} with a cost and a price${tag}: paid ${money(pp)}, worth ${money(pw)}. You're ${d >= 0 ? "up" : "down"} ${money(Math.abs(d))} on paper${pp ? ` (${d >= 0 ? "+" : "−"}${Math.round(Math.abs(d) / pp * 100)}%)` : ""}.${skip ? ` ${skip} other${skip === 1 ? "" : "s"} (worth ${money(total - pw)}) left out: no cost or no price.` : ""}`, list: f.when && list.length <= 40 ? list : undefined };
  }
  if (!n && f.status === "sold") return { text: `No sales recorded${f.words.length ? ` matching "${f.words.join(" ")}"` : ""}${f.chan ? " " + f.chan : ""}${f.when ? " " + f.when : ""}. Mark an item sold from its page and it shows up here.` };
  if (!n && f.when) return { text: `Nothing${f.words.length ? ` matching "${f.words.join(" ")}"` : ""} came in ${f.when}.` };
  if (!n && (f.tests.length || f.status)) {
    // Items that are someone else's (a collector's own stuff) aren't counted as yours, but say so instead of "none".
    if (f.status === "listed") return { text: "Nothing marked listed right now." };
    const theirs = items.filter((i) => i.owner && (f.status ? i.status === f.status || (f.status === "in_hand" && i.status === "listed") : i.status !== "sold") && f.tests.every((t) => t(i)));
    if (theirs.length) { const who = [...new Set(theirs.map((i) => i.owner))].join(" / ");
      const tw = theirs.reduce((a, i) => a + val(i), 0);
      return { text: `None of yours in hand. ${theirs.length} belong${theirs.length === 1 ? "s" : ""} to ${who}${tw > 0 ? `, worth ${money(tw)}` : ""}.`, list: theirs.length <= 15 ? theirs : undefined }; }
    // R241: say what was looked for: "No Yu-Gi-Oh items in hand right now.", 'No PSA 10s matching "lugia"', 'Nothing matching "zzz"'.
    const lbl = f.noun?.[1] || f.gradeL?.[1], nmL = f.words.filter((x) => !(f.setWords || []).includes(x)), nmE = nmL.length ? ` matching "${nmL.join(" ")}"` : "", pcE = /^with(out)? /.test(f.pic || "") && f.noun?.[1] !== f.pic ? ` ${f.pic}` : "", stE = (f.setQ ? ` from ${f.setQ}` : "") + (f.rangeL ? ` ${f.rangeL}` : "") + pcE;   // R269: 'No slabs matching "charizard" with no price yet'
    return { text: lbl ? `No ${lbl}${nmE}${stE} in hand right now.` : nmE || stE ? `Nothing${nmE}${stE} in hand right now.` : "None of those in hand right now.", lookup: f.words.length && !pcE ? f.words.join(" ") : undefined };
  }
  // R240: "how many cards from base set" said "5 items matching," with nothing after it: name the set.
  const setTag = f.setQ ? ` from ${f.setQ}` : "";
  const nmW = f.words.filter((x) => !(f.setWords || []).includes(x));   // "value of cards from jungle": the set is already said
  const nameTag = (w) => /matching$/.test(w) ? (nmW.length ? `${w} "${nmW.join(" ")}"${setTag}` : setTag ? w.replace(/ ?matching$/, setTag).trim() : /^with(out)? /.test(f.pic || "") ? w.replace(/ ?matching$/, " " + f.pic).trim() : w) : w;   // R267: "6 cards with no price yet", not "6 cards matching"
  const whenTag = f.when ? ` that ${f.status === "sold" ? "sold" : "came in"} ${f.when}` : "";   // R254: '202 cards that came in this month'
  const unitOf = (k) => unitOf0(k).replace(/\s+$/, "") + whenTag;
  const unitOf0 = (k) => f.noun && what === f.pic ? `${k} ${k === 1 ? f.noun[0] : f.noun[1]}` : f.gradeL && what === f.gradeL[1] ? `${k} ${k === 1 ? f.gradeL[0] : f.gradeL[1]}` : /matching$/.test(what) && f.gradeL ? `${k} ${k === 1 ? f.gradeL[0] : f.gradeL[1]}${f.nounFull && !f.words.length ? "" : " " + nameTag(what)}`   // R236: '18 slabs matching "charizard"', not '18 items'
    : `${k} item${k === 1 ? "" : "s"} ${nameTag(what)}`;   // R223: '22 items matching "charizard"'    // "25 boxes", not "25 items boxes"
  if (/how many|count|number of/.test(q)) return { text: `${unitOf(n)}${total > 0 ? `, worth ${money(total)}` : ""}.${pcNote}`, list: list.length <= 30 ? list : undefined };
  if (/worth|value|total/.test(q)) return { text: `${unitOf(n)}, worth ${money(total)}${paid ? ` (paid ${money(paid)})` : ""}.${pcNote}`, list: list.length <= 15 ? list : undefined };
  if (f.tests.length || f.status) {
    if (!list.length) return { text: "Didn't find anything like that in hand." };
    if (f.status === "sold") return { text: `${n} sold${f.chan ? " " + f.chan : ""}${f.when ? " " + f.when : ""}${f.words.length ? ` matching "${f.words.join(" ")}"` : ""} for ${money(total)}${paid ? ` (paid ${money(paid)})` : ""}:`, list };
    return { text: f.when ? `${n}${f.words.length ? ` matching "${f.words.join(" ")}"` : ""} came in ${f.when} (${money(total)}${paid ? `, paid ${money(paid)}` : ""}):` : f.status === "in_transit" ? `${n} on the way (${money(total)}${paid ? `, paid ${money(paid)}` : ""}):` : f.pic || f.chan ? (() => { const more = f.tests.length > [f.chan, f.pic].filter(Boolean).length;   // R220: "10 Japanese items matching "charizard"", not "10 Japanese matching"
        if (more && /^with(out)? /.test(f.pic || "") && f.gradeL && !f.chan) return `${n} ${f.gradeL[n === 1 ? 0 : 1]} ${f.pic}${f.words.length ? ` matching "${f.words.join(" ")}"` : ""}${f.rangeL ? " " + f.rangeL : ""}${total > 0 ? ` (${money(total)})` : ""}:`;   // R267: "8 slabs with no price yet"
        const lab = more && f.noun ? f.noun[n === 1 ? 0 : 1] : f.pic; const nm = more && f.words.length ? ` matching "${f.words.join(" ")}"${f.rangeL ? " " + f.rangeL : ""}` : more && f.rangeL ? ` ${f.rangeL}` : more && !f.cardW && !f.nounFull ? " matching" : "";   // R247: "cards" alone adds no "matching"
        return `${n} ${[f.chan, lab].filter(Boolean).join(" ")}${nm}${total > 0 ? ` (${money(total)})` : ""}:`; })() : what === f.gradeL?.[1] ? `${unitOf(n)} (${money(total)}):` : f.gradeL && !f.words.length && f.rangeL && !setTag && !planHit ? `${n} ${n === 1 ? f.gradeL[0] : f.gradeL[1]} ${f.rangeL} (${money(total)}):`   // R244: "1 slab over $500"
      : f.gradeL && f.words.length && !setTag && !planHit ? `${unitOf(n)}${f.rangeL && !unitOf(n).includes(f.rangeL) ? ` ${f.rangeL}` : ""} (${money(total)}):`   // R262: "2 PSA 10s matching "charizard"", not "Found 2"
      : `Found ${n}${f.words.length ? ` matching "${f.words.join(" ")}"` : ""}${setTag}${f.rangeL ? ` ${f.rangeL}` : ""}${planHit ? (planHit === "pc" ? " in My collection" : ` in your ${planLabel} pile`) : ""} (${money(total)}):`, list: f.when || f.status === "in_transit" ? list : [...list].sort((a, b) => val(b) - val(a)),
      ...(/without a photo|no price|cert number|cert that looks wrong|no grade/.test(f.pic || "") ? { action: { label: "Open Check-up", open: "checkup" } } : {}) };   // full list: the chat shows 40 + "Show all"
  }
  // Last try: the leftover words as an inventory search ("what's my 1st edition", "got any gold star"). Only short leftovers, so a real question isn't read as a name.
  const rest = q.replace(/[?.!,]/g, " ").replace(/^\s*(what(?:'s| is| are|s)?|show(?: me)?|got|any|do i have|is there|are there|where(?:'s| is)?)\b/, " ")
    .replace(/\b(my|the|a|an|me|all|any|i|have|got|of|please|cards?|items?|some|stuff)\b/g, " ").replace(/\s+/g, " ").trim();
  if (rest && rest.split(" ").length <= 4) {
    const hit = invSearch(items, rest), L = (items || []).filter((i) => (i.status === "in_hand" || i.status === "listed") && !i.owner && hit(i)).sort((a, b) => val(b) - val(a));
    if (L.length) return { text: `Found ${L.length} (${money(L.reduce((a, i) => a + val(i), 0))}) matching "${rest}":`, list: L };
  }
  return { text: `I didn't catch that. ${tryFor(q)}` };
}

// Items a spoken phrase means ("the lugia", "psa 9s", "japanese slabs under $50"), for wheel talk.
// Names first, exact words; then the same filters Ask uses; then typo matching.
const GENERIC = /^(psa|bgs|cgc|sgc|tag|ngc|pcgs|beckett|slabs?|raws?|graded|ungraded|cards?|items?|packs?|box|boxes|booster|coins?|comics?|games?|sealed|singles|sports?|etbs?|tins?|vintage|japanese|chinese|korean|english|pok[eé]mon|\d+(\.\d+)?s?|over|under|above|below|than|less|more|between|and|or|worth|gem|mint|\$.*)$/;
export function matchItems(phrase, items) {
  const q = String(phrase || "").toLowerCase().replace(/[?!,]/g, " ").replace(/^\s*(all|any|every|some|my|the|a|an)\s+(of\s+)?((my|the)\s+)?/, "").replace(/\s+/g, " ").trim(), ws = q.split(" ").filter((w) => w && !/^(the|my|a|an|of|from|in|that|are|is|which|with)$/.test(w));
  if (!ws.length) return [];
  if (/^(cards?|items?|stuff|things?|everything)$/.test(q)) return [...items];
  const all = items.map((i) => ` ${txt(i).replace(/[^a-z0-9.é]+/g, " ")} `), has = (w, s) => s.includes(` ${w.replace(/[^a-z0-9.é]+/g, " ").trim()} `);
  if (ws.some((w) => !GENERIC.test(w)) && !/\$|\b(under|over|above|below|less|more|between)\b/.test(q)) {
    const one = ws.map((w) => (all.some((s) => has(w, s)) || !/[^s]s$/.test(w) ? w : w.slice(0, -1))), hit = items.filter((_, k) => one.every((w) => has(w, all[k])));
    // "charizard" is the card named that before a Magmar from a Charizard deck: the name, grader and grade win over set and variant words.
    const named = hit.filter((i) => { const s = ` ${[i.title, i.card_number ?? i.number, i.grader, i.grade].filter(Boolean).join(" ").toLowerCase().replace(/\s*\(.*?\)/g, " ").replace(/[^a-z0-9.é]+/g, " ")} `; return one.every((w) => has(w, s)); });
    if (hit.length) return named.length ? named : hit;
  }
  const f = filters(q, new Date(), { items });
  if (f.words.length) f.fuzzy = new Set(f.words.filter((w) => !all.some((s) => s.includes(w))));
  if (f.tests.length) return items.filter((i) => f.tests.every((t) => t(i)));
  return items.filter(invSearch(items, ws.join(" ")));
}

export const HELP = `Try: "how many PSA 10s", "Japanese slabs", "value of my coins", "top 10 slabs", "find Charizard", "what grades do I have", "most valuable Charizard", "what did I buy in November", "how many 151 cards", "best sale", "raw cards over $50", "cards between $50 and $100", "cards from 1999", "how many booster boxes", "how much have I spent", "English vs Japanese", "what did I buy last", "what should I sell", "what's coming in the mail", "what went up", "what did I sell this month", "what did I make on Whatnot", "how many from eBay", "what's on hold", "what am I losing money on", "which prices need checking", "how many duplicates", "missing photos", "what has no cost", "what should I grade", "anything late", "VD-0058", "put my Charizard in the wheel".`;

// R257: when a question isn't understood, suggest 5 examples (ones that share a word with it first), not all 30.
const HELP_EX = HELP.match(/"[^"]+"/g).map((s) => s.slice(1, -1));
const HELP_STOP = new Set(["what", "how", "many", "my", "the", "did", "i", "is", "are", "a", "of", "do", "in", "on", "to", "and", "for", "much", "have", "should", "has", "from", "this"]);
export function tryFor(q) {
  const ws = String(q || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !HELP_STOP.has(w));
  const score = (ex) => { const e = ex.toLowerCase(); return ws.filter((w) => e.includes(w) || (w.length > 4 && e.includes(w.slice(0, -1)))).length; };
  const hits = HELP_EX.map((ex, k) => [ex, score(ex), k]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(([ex]) => ex);
  const pick = [...new Set([...hits.slice(0, 3), "how many PSA 10s", "find Charizard", "what should I sell", "most valuable Charizard", "what did I buy last"])].slice(0, 5);
  return `Try: ${pick.map((s) => `"${s}"`).join(", ")}. Say "help" for more.`;
}
