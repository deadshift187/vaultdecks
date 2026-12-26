// Find one exact slab for sale by its cert number. Opens searches in the person's own browser: free, no keys, nothing scraped.
// Only finds listings where the seller typed the cert (or a site indexed it). A cert that shows only in the photo won't come up.
export function certHunt(cert, grader = "") {
  const c = String(cert || "").trim();
  if (!/^\d{6,12}(-\d{3})?$/.test(c)) return [];
  const e = encodeURIComponent, g = String(grader || "").trim();
  const sites = ["ebay.com", "mercari.com", "whatnot.com", "facebook.com", "tcgplayer.com", "goldin.co", "pwccmarketplace.com", "reddit.com"].map((s) => "site:" + s).join(" OR ");
  return [
    ["eBay now", `https://www.ebay.com/sch/i.html?_nkw=${e(c)}&LH_TitleDesc=1&_sop=10`],
    ["eBay sold", `https://www.ebay.com/sch/i.html?_nkw=${e(c)}&LH_Sold=1&LH_Complete=1&_sop=13`],
    ["Selling sites", `https://www.google.com/search?q=${e(`"${c}" (${sites})`)}`],
    ["Whole web", `https://www.google.com/search?q=${e([`"${c}"`, g].filter(Boolean).join(" "))}`],
  ];
}
