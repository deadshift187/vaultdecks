// Does an inventory item look like this Explore card? Free, local, no lookups.
// Name words must all be in the item title; if the item has a set or card number, they must agree too.
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9#\- ]/g, " ");
const STOP = new Set(["the", "of", "a", "and", "card", "promo"]);
const LANG = new Set(["japanese", "chinese", "korean"]);
const ERA = new Set(["scarlet", "violet", "sword", "shield", "sun", "moon", "black", "white", "mega", "evolution", "pokemon", "set", "series", "expansion", "trading", "game", "tcg"]);
// Explore list → item categories it can be. A video game is never a card pack; an item filed under "other" (or nothing) isn't judged.
const CATS = { videogames: ["video_games"], coins: ["coins"], funko: ["funko", "toys"], lego: ["lego", "toys"], comics: ["comics", "magazines"] };
const CARD_CATS = ["tcg", "non_sports_cards", "sports_cards"];
export function catClash(c, item) {
  const ic = item?.category; if (!ic || ic === "other" || !c?.game) return false;
  return !(CATS[c.game] || CARD_CATS).includes(ic);
}
export function cardParts(c) {
  const raw = norm(String(c.name || "").replace(/\s*\[.*?\]/g, ""));
  const num = (raw.match(/#\s*([a-z]*\d+[a-z]*)/) || [])[1] || (raw.match(/\b([a-z]{2,5}\d*-[a-z]{0,3}\d+)\b/) || [])[1] || null;
  const words = raw.replace(/#\s*\S+/g, " ").replace(/\b[a-z]{2,5}\d*-[a-z]{0,3}\d+\b/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
  const set = norm(c.set).split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
  return { words, num, set };
}
export function owns(c, item, parts = cardParts(c)) {
  if (!item || item.status === "sold" || item.status === "merged" || !parts.words.length || catClash(c, item)) return false;
  const title = ` ${norm(item.title)} `;
  if (!parts.words.every((w) => title.includes(` ${w} `))) return false;
  const inum = norm(String(item.card_number || "").split("/")[0]).trim().replace(/^0+(?=\d)/, "");
  const cnum = (parts.num || "").replace(/^0+(?=\d)/, "");
  if (inum && cnum && inum !== cnum && !cnum.endsWith(inum) && !inum.endsWith(cnum)) return false;
  // Era words ("Scarlet & Violet", "Sword & Shield") are shared by dozens of sets: the set's own words must all show up
  // in the item's set or title ("151" vs "Obsidian Flames"). A set made only of era words needs all of them.
  const iset = norm(item.set_name);
  // A set name in another script ("剑&盾 洪荒演武") is still a set: its words just have to be in the title.
  if ((iset.trim() || String(item.set_name || "").trim()) && parts.set.length) {
    const hay = ` ${iset} ${norm(item.title)} `.replace(/ (jp|jpn) /g, " japanese ").replace(/ (cn|chn|simplified|traditional) /g, " chinese ").replace(/ kr /g, " korean ");
    // Language: only a clash counts (card says Japanese, item says Chinese). An item that doesn't say is not penalized.
    const clang = parts.set.find((w) => LANG.has(w)), ilang = [...LANG].find((l) => hay.includes(` ${l} `));
    if (clang && ilang && clang !== ilang) return false;
    const own = parts.set.filter((w) => !ERA.has(w) && !LANG.has(w)), rest = parts.set.filter((w) => !LANG.has(w)), need = own.length ? own : rest.length ? rest : parts.set;
    if (!need.every((w) => hay.includes(` ${w} `) || hay.includes(` ${w}`))) return false;
  }
  return true;
}
export const ownedBy = (c, items) => { const p = cardParts(c); return (items || []).filter((i) => owns(c, i, p)); };
