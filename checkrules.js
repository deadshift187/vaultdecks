// Check-up rules that are easy to get wrong, kept here so tests can reach them (free, local, no lookups).

// Graders with a public cert lookup (and on stolen-cert lists). A small grader with no lookup ("CG" film cells) isn't nagged for a cert.
export const CERT_GRADERS = /^\s*(PSA|PSA\/DNA|CGC|CSG|BGS|BECKETT|BVG|BCCG|SGC|TAG|ACE|HGA|ISA|NGC|PCGS|ANACS|ICG|JSA)\b/i;
export const needsCert = (i) => CERT_GRADERS.test(i?.grader || "") && !String(i?.cert ?? "").trim();

// One spelling per language for comparing: "JP" = "Japanese", "EN" = "English", "CN" / "Chinese (Simplified)" = "Simplified Chinese".
export const langKey = (s) => { const t = String(s ?? "").toLowerCase().trim();
  return /^(jp|ja|jpn)$/.test(t) ? "japanese" : /^(en|eng)$/.test(t) ? "english" : /^(cn|zh)$|chinese \(simplified\)/.test(t) ? "simplified chinese" : t; };

// Possible-duplicate key: same name, set, number, grade, variant and language. Variant and language count: two film strips of
// different scenes, a pack filed beside boxes, or a JP and an EN copy aren't dupes.
export const dupeKey = (i) => [i.title, i.set_name, i.card_number ?? i.number, i.grader, i.grade, i.variant]
  .map((x) => String(x ?? "").toLowerCase().trim()).concat(langKey(i.language)).join("|");

// Duplicates (shared by Check-up and Ask): same cert twice, or same name/set/number/grade with qty 1 and the same price.
// Not duplicates: one-of-a-kind things (film cells, 1/1s, customs) or copies priced differently (merging would keep one price).
export function findDupes(list) {
  const byCert = new Map(), byKey = new Map();
  for (const i of list) {
    const c = String(i.cert ?? "").replace(/\D/g, "");
    if (c.length >= 5) byCert.set(c, [...(byCert.get(c) || []), i]);
    if (i.title && !i.cert) byKey.set(dupeKey(i), [...(byKey.get(dupeKey(i)) || []), i]);
  }
  const oneOff = (i) => /\b(film ?cells?|1\/1|one of a kind|custom)\b/i.test(`${i.title || ""} ${i.set_name || ""}`);
  const samePrice = (g) => g.every((i) => Math.abs((Number(i.market) || 0) - (Number(g[0].market) || 0)) < 0.01);
  return {
    dupCert: [...byCert.values()].filter((g) => g.length > 1).flat(),
    dupGroups: [...byKey.values()].filter((g) => g.length > 1 && g.every((i) => (i.qty || 1) === 1) && !g.some(oneOff) && samePrice(g)),
  };
}

// Cert number that can't be right: partial ("62?36…", "marker covers digits"), or the wrong shape for its grader.
// Loose on purpose (old/short certs exist): flags only what can never verify. Returns a short reason, or "" when it looks fine.
const CERT_SHAPES = [
  [/^PSA\/DNA/i, /^[A-Z]{0,2}\d{5,10}$/, "PSA/DNA certs are digits (sometimes 2 letters first)"],
  [/^PSA/i, /^\d{7,10}$/, "PSA certs are 7–10 digits"],
  [/^(CGC|CSG)/i, /^\d{7,10}$/, "CGC certs are 7–10 digits"],
  [/^(BGS|BECKETT|BVG|BCCG)/i, /^\d{7,10}$/, "Beckett certs are 7–10 digits"],
  [/^SGC/i, /^\d{6,10}(-\d{3})?$/, "SGC certs are 6–10 digits"],
  [/^NGC/i, /^\d{6,10}(-\d{3})?$/, "NGC certs look like 1234567-001"],
  [/^PCGS/i, /^\d{6,10}$/, "PCGS certs are 6–10 digits"],
];
export function certProblem(i) {
  const raw = String(i?.cert ?? "").trim();
  if (!raw || !CERT_GRADERS.test(i?.grader || "")) return "";
  if (/[?…]|\.\.\.|\b(marker|cover(s|ed)?|unknown|unreadable|n\/a|tbd|missing)\b/i.test(raw)) return "partial or unreadable";
  const c = raw.replace(/^(cert|#|no\.?)\s*/i, "").replace(/\s+/g, "").toUpperCase();
  const g = String(i.grader).trim();
  for (const [who, shape, why] of CERT_SHAPES) if (who.test(g)) return shape.test(c) ? "" : why;
  return /^[A-Z0-9-]{4,16}$/.test(c) ? "" : "odd characters";
}
