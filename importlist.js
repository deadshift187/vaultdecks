// Bring in a list: a spreadsheet saved as CSV (or cells pasted from one) becomes items. Runs on the phone: no AI, no scans used.
// readTable(text) -> { head, rows }   guess(head) -> { field: column }   toItems(table, map, have) -> { items, noName, here, zero }
// toSheet(items) -> CSV text of what you own, which comes back in the same way.
export const FIELDS = [
  ["title", "Name", ["product name", "card name", "item name", "title", "name", "product", "card", "item", "player", "description"]],
  ["set_name", "Set", ["set name", "set", "card set", "console name", "series", "expansion", "edition name"]],
  ["card_number", "Number", ["card number", "collector number", "number", "card no", "no", "num"]],
  ["variant", "Version", ["variant", "variance", "printing", "parallel", "finish", "foil", "version"]],
  ["grader", "Grading company", ["grading company", "grader", "grade company", "graded by", "grading service", "company"]],
  ["grade", "Grade", ["grade", "card grade", "numeric grade"]],
  ["cert", "Cert number", ["cert number", "certification number", "certificate number", "cert", "cert no", "certification"]],
  ["condition", "Condition", ["condition", "card condition", "quality"]],
  ["qty", "How many", ["quantity", "qty", "total quantity", "add to quantity", "count", "copies", "how many"]],
  ["cost", "What you paid (each)", ["average cost paid", "average cost", "cost", "price paid", "purchase price", "cost basis", "paid", "what you paid", "buy price", "unit cost", "cost per item", "cost each", "my cost"]],
  ["cost_all", "What you paid (whole line)", ["total cost", "total paid", "cost total", "total purchase price"]],
  ["market", "Worth (each)", ["market price", "tcg market price", "market value", "market", "current value", "current price", "estimated value", "value", "worth", "price"]],
  ["category", "Kind", ["category", "product line", "game", "sport", "kind", "type"]],
  ["language", "Language", ["language", "lang"]],
  ["year", "Year", ["year", "release year"]],
  ["location", "Where it is", ["location", "storage", "box", "binder", "shelf", "where"]],
  ["received_at", "Date bought", ["date purchased", "purchase date", "date bought", "bought on", "acquired", "date acquired", "date added"]],
  ["upc", "Barcode", ["upc", "barcode"]],
  ["notes", "Notes", ["notes", "note", "comments", "comment"]],
  ["sku", "Item code", ["sku", "item code", "custom label"]],
  ["status", "Status (sold ones stay out)", ["status"]],
];
const norm = (h) => String(h ?? "").toLowerCase().replace(/\(.*?\)/g, " ").replace(/#/g, " number ").replace(/[^a-z0-9]+/g, " ").trim().replace(/^card number number$/, "card number");

export function readTable(text) {
  const t = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"), top = t.split("\n").filter((l) => l.trim()).slice(0, 10).map((l) => l.replace(/"[^"]*"/g, ""));
  const count = (d) => Math.max(0, ...top.map((l) => l.split(d).length - 1)), sep = ["\t", ",", ";"].map((d) => [d, count(d)]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { q = true; cell = ""; } else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const full = rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
  // Some files start with a title line: the column names are the row that names the most columns.
  let at = 0, best = 0; full.slice(0, 10).forEach((r, k) => { const n = Object.keys(guess(r)).length; if (n > best) { best = n; at = k; } });
  return { head: full[at] || [], rows: full.slice(at + 1) };
}

export function guess(head) {
  const h = head.map(norm), used = new Set(), out = {};
  // Best word for a field first, over all fields, so "Card" is only the name when nothing better is there.
  for (const [f, , words] of FIELDS) for (const w of words) { const k = h.findIndex((x, i) => x === w && !used.has(i)); if (k >= 0) { out[f] = k; used.add(k); break; } }
  return out;
}

export function amount(v) {
  let s = String(v ?? "").trim(); if (!s || /^-|^\(/.test(s)) return null; s = s.replace(/[^\d.,]/g, "");
  if (/,\d{1,2}$/.test(s) && (s.match(/,/g) || []).length === 1 && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(/,/g, "");
  const n = Number(s); return s && Number.isFinite(n) && n < 1e9 ? Math.round(n * 100) / 100 : null;
}
export function day(v) {
  const s = String(v || ""); let y, m, d, x;
  if ((x = s.match(/^(\d{4})-(\d\d?)-(\d\d?)/))) [, y, m, d] = x; else if ((x = s.match(/^(\d\d?)[/.-](\d\d?)[/.-](\d{4}|\d\d)\b/))) { [, m, d, y] = x; if (+m > 12) [m, d] = [d, m]; if (y.length === 2) y = "20" + y; } else return null;
  const t = new Date(Date.UTC(+y, m - 1, +d)); return +y > 1900 && t.getUTCMonth() === m - 1 && t.getUTCDate() === +d ? t.toISOString().slice(0, 10) : null;
}
const CO = "PSA|BGS|BVG|BECKETT|CGC|CBCS|SGC|TAG|ACE|NGC|PCGS|WATA|VGA|HGA|GMA|AFA|ANACS|PMG";
// "PSA 10", "CGC 9.5 Gem Mint", "Gem Mint 10", "MS64" -> company + grade
export function gradeOf(company, grade) {
  const all = `${company || ""} ${grade || ""}`.toUpperCase(), co = (all.match(new RegExp(`\\b(${CO})\\b`)) || [])[1], coin = String(grade || "").toUpperCase().match(/\b(MS|PR|PF|SP|AU|XF|EF|VF|F|VG|G|AG)[- ]?(\d{1,2})\b(\+?)/);
  const num = String(grade || "").match(/(?:^|[^\d.])(10|\d)(?:\.(\d))?(?![\d.])/), g = coin && /NGC|PCGS|ANACS/.test(co || "") ? coin[1] + coin[2] + coin[3] : num ? num[1] + (num[2] && num[2] !== "0" ? "." + num[2] : "") : /authentic/i.test(grade || "") ? "Authentic" : null;
  return co && g ? { grader: co === "BECKETT" ? "BGS" : co, grade: g } : null;
}
const KINDS = [[/baseball|basketball|football|soccer|hockey|sports? ?cards?|wrestling|\bufc\b|\bf1\b|\bnfl\b|\bnba\b|\bmlb\b/i, "sports_cards"], [/pok[eé]mon|magic|yu-?gi|lorcana|one piece|tcg|trading card|digimon|flesh and blood|dragon ball|star wars.*unlimited/i, "tcg"], [/comic/i, "comics"], [/\bcoins?\b|bullion/i, "coins"], [/currency|bank ?note/i, "currency"], [/funko/i, "funko"], [/lego/i, "lego"],
  [/video ?game|nintendo|playstation|xbox|sega|game ?boy|\bnes\b|\bsnes\b/i, "video_games"], [/sneaker|shoe/i, "sneakers"], [/vinyl|record/i, "vinyl"], [/\btoys?\b|figure/i, "toys"], [/watch/i, "watches"], [/stamp/i, "stamps"], [/apparel|shirt|clothing/i, "apparel"], [/autograph/i, "autographs"], [/memorabilia/i, "memorabilia"], [/movie|dvd|vhs/i, "movies"], [/magazine/i, "magazines"], [/\bbooks?\b/i, "books"], [/\bart\b/i, "art"], [/non-?sports/i, "non_sports_cards"]];
// Pokémon people actually write down without saying "Pokémon". Whole words only, and none that are also everyday words.
const MONS = /\b(pikachu|raichu|charizard|charmander|charmeleon|blastoise|squirtle|wartortle|venusaur|bulbasaur|ivysaur|mewtwo|mew|gengar|haunter|gastly|eevee|vaporeon|jolteon|flareon|espeon|umbreon|leafeon|glaceon|sylveon|dragonite|dragonair|dratini|gyarados|magikarp|snorlax|lugia|ho-?oh|celebi|rayquaza|groudon|kyogre|lucario|gardevoir|greninja|arceus|giratina|dialga|palkia|darkrai|articuno|zapdos|moltres|alakazam|machamp|arcanine|ninetales|vulpix|jigglypuff|clefairy|psyduck|cubone|togepi|tyranitar|scizor|typhlosion|feraligatr|meganium|cyndaquil|totodile|chikorita|blaziken|sceptile|swampert|mudkip|torchic|treecko|garchomp|zoroark|reshiram|zekrom|kyurem|xerneas|yveltal|zygarde|mimikyu|rowlet|decidueye|incineroar|litten|zacian|zamazenta|eternatus|grookey|scorbunny|sobble|koraidon|miraidon|sprigatito|fuecoco|quaxly|terapagos|arbok|ekans|nidoking|nidoqueen|hitmonchan|poliwrath|chansey|kangaskhan|scyther|lapras|aerodactyl|kabuto|omanyte|latias|latios|deoxys|jirachi|metagross|salamence)\b/i;
const CARDS = new Set(["tcg", "sports_cards", "non_sports_cards"]), KEYS = new Set(KINDS.map((k) => k[1]));
const kindOf = (r) => { const c = String(r.category || "").trim(), k = c.toLowerCase().replace(/[^a-z]+/g, "_"); if (KEYS.has(k)) return k; for (const t of [c, `${r.set_name || ""} ${r.title || ""}`]) for (const [re, v] of KINDS) if (t.trim() && re.test(t)) return v; if (MONS.test(r.title || "")) return "tcg"; return r.card_number || r.set_name ? "tcg" : "other"; };
const typeOf = (t, kind, graded) => (graded ? "slab" : /booster box|display box|\betb\b|elite trainer|\bcase\b|\btins?\b|collection box|premium collection|\bbundle\b|blaster|hobby box|\bsealed\b/i.test(t) ? "sealed" : /booster pack|\bpacks?\b/i.test(t) && CARDS.has(kind) ? "pack" : ["tcg", "sports_cards", "non_sports_cards", "coins", "comics"].includes(kind) ? "raw" : "other");
const tag = (s) => { let a = 5381; for (const c of s) a = (Math.imul(a, 33) + c.charCodeAt(0)) | 0; return (a >>> 0).toString(36); };

// have = items already in the vault: the same cert, or the same line from an earlier import, is left out.
export function toItems({ rows }, map, have = []) {
  const certs = new Set(have.map((i) => String(i.cert || "").replace(/\D/g, "")).filter((c) => c.length > 4)), before = new Set(have.map((i) => i.attributes?.import_line).filter(Boolean)), seen = new Map(), codes = new Set(have.filter((i) => i.sku).map((i) => i.sku + "|" + norm(i.title)));
  const out = { items: [], noName: 0, here: 0, zero: 0 };
  for (const row of rows) {
    const g = (f) => (map[f] == null || map[f] < 0 ? "" : String(row[map[f]] ?? "").trim().replace(/^'(?=[=+\-@])/, "")), r = { title: g("title"), set_name: g("set_name"), card_number: g("card_number"), category: g("category") };
    if (!r.title) { out.noName++; continue; }
    const q = g("qty"), qty = q === "" ? 1 : Math.floor(Number(q.replace(/,/g, ""))); if (!(qty > 0) || /^(sold|returned|cancell?ed|merged)$/i.test(g("status"))) { out.zero++; continue; }
    const base = tag(row.join("\u0001")), n = (seen.get(base) || 0) + 1; seen.set(base, n);   // two identical lines are two items
    const line = `${base}-${n}`, cert = g("cert").replace(/^#/, "").replace(/\.0$/, ""), cd = cert.replace(/\D/g, "");
    if (before.has(line) || (g("sku") && codes.has(g("sku") + "|" + norm(r.title))) || (cd.length > 4 && certs.has(cd))) { out.here++; continue; } if (cd.length > 4) certs.add(cd);
    const gr = gradeOf(g("grader"), g("grade")) || gradeOf("", g("condition")) || (map.grader == null && map.grade == null ? gradeOf("", (r.title.match(new RegExp(`\\b(?:${CO})\\s*(?:MS|PR|PF|AU)?-?\\d{1,2}(?:\\.5)?\\b`, "i")) || [])[0]) : null);
    const kind = kindOf(r), each = amount(g("cost")), all = amount(g("cost_all")), market = amount(g("market")), lang = g("language");
    out.items.push({ title: r.title.slice(0, 200), set_name: r.set_name || null, card_number: r.card_number.replace(/^#/, "") || null, variant: g("variant") || null, language: lang || null, year: (g("year").match(/\d{4}/) || [])[0] || null,
      grader: gr?.grader || null, grade: gr?.grade || null, cert: cert || null, condition: gr ? null : g("condition") || null, qty, cost: each ?? (all != null ? Math.round((all / qty) * 100) / 100 : null),
      market: market > 0 ? market : null, market_src: market > 0 ? "From your list" : null, category: kind, type: typeOf(`${r.title} ${r.set_name}`, kind, !!gr), status: "in_hand", location: g("location") || null, received_at: day(g("received_at")), upc: g("upc").replace(/\D/g, "") || null, notes: g("notes") || null, attributes: { import_line: line } });
  }
  return out;
}

const OUT = [["Name", "title"], ["Set", "set_name"], ["Card number", "card_number"], ["Version", "variant"], ["Language", "language"], ["Year", "year"], ["Grading company", "grader"], ["Grade", "grade"], ["Cert number", "cert"], ["Condition", "condition"], ["Quantity", "qty"], ["Cost", "cost"], ["Market value", "market"], ["Category", "category"], ["Location", "location"], ["Date bought", "received_at"], ["Barcode", "upc"], ["Notes", "notes"], ["Status", "status"], ["SKU", "sku"], ["Sold price", "sold_price"], ["Sold on", "sold_at"]];
export function toSheet(items) {
  const cell = (v) => { let s = String(v ?? ""); if (typeof v !== "number" && /^[=+\-@]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };   // a name can't run as a formula
  return "\uFEFF" + [OUT.map((c) => c[0]), ...items.map((i) => OUT.map(([, k]) => (k === "sold_at" ? String(i.sold_at || "").slice(0, 10) : i[k])))].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
