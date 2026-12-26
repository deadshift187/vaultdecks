// Search words for an item without repeats: titles often already hold the set name or grade ("... Japanese Neo" + set "Japanese Neo").
export function searchQ(it) {
  const out = [];
  for (const part of [it.title, it.set_name, it.number, [it.grader, it.grade].filter(Boolean).join(" ")]) {
    const s = String(part ?? "").trim(); if (!s) continue;
    const re = new RegExp(`(^|\\W)${s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\W|$)`);
    if (!re.test(out.join(" ").toLowerCase())) out.push(s);
  }
  return out.join(" ");
}
