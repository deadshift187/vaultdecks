// Pictures for Explore items whose price list has none: LEGO by set number, coins by type (example photos from Wikimedia Commons).
// Comics, video games and Funko have no free source that shows the exact item, so they stay picture-less (search only).
const COINS = {
  "Lincoln Wheat Penny": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/88/1909-S_VDB_Lincoln_cent_obverse.jpg/500px-1909-S_VDB_Lincoln_cent_obverse.jpg",
  "Washington Quarter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/1932_Washington_quarter_obverse.jpg/500px-1932_Washington_quarter_obverse.jpg",
  "Barber Half Dollar": "https://upload.wikimedia.org/wikipedia/commons/1/18/1899_half_dollar_obv.jpg",
  "Barber Quarter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/1903_proof_Barber_quarter_obverse.jpg/500px-1903_proof_Barber_quarter_obverse.jpg",
  "Seated Liberty Quarter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/NNC-US-1873-25C-Seated_Liberty_%28arrows%29_obverse_%28cropped%29.jpg/500px-NNC-US-1873-25C-Seated_Liberty_%28arrows%29_obverse_%28cropped%29.jpg",
  "Seated Liberty Half Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/1858_Seated_Liberty_half_dollar_obverse.jpg/500px-1858_Seated_Liberty_half_dollar_obverse.jpg",
  "Capped Bust Half Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/1834_Bust_half_dollar_obverse.jpg/500px-1834_Bust_half_dollar_obverse.jpg",
  "Classic Head Half Cent": "https://upload.wikimedia.org/wikipedia/commons/b/b8/1834_Classic_Head_half_cent_obv.jpg",
  "Morgan Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c6/1879S_Morgan_Dollar_NGC_MS67plus_Obverse.png/500px-1879S_Morgan_Dollar_NGC_MS67plus_Obverse.png",
  "Peace Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9d/NNC-US-1921-1%24-Peace_dollar.jpg/500px-NNC-US-1921-1%24-Peace_dollar.jpg",
  "Eisenhower Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b9/1974S_Eisenhower_Obverse.jpg/500px-1974S_Eisenhower_Obverse.jpg",
  "Susan B Anthony Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/1981-S_SBA%24_Type_Two_Deep_Cameo.jpg/500px-1981-S_SBA%24_Type_Two_Deep_Cameo.jpg",
  "Sacagawea Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/54/2003_Sacagawea_Rev.png/500px-2003_Sacagawea_Rev.png",
  "Presidential Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0a/George_Washington_Presidential_%241_Coin_obverse.png/500px-George_Washington_Presidential_%241_Coin_obverse.png",
  "American Innovation Dollar": "https://upload.wikimedia.org/wikipedia/commons/b/b0/2022_American_Innovation_Dollar_Obverse.png",
  "Trade Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/1884_T%241_Trade_Dollar_%28Judd-1732%29.jpg/500px-1884_T%241_Trade_Dollar_%28Judd-1732%29.jpg",
  "Seated Liberty Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/61/1871_Proof_Seated_Liberty_dollar_reverse.jpg/500px-1871_Proof_Seated_Liberty_dollar_reverse.jpg",
  "Draped Bust Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/1796_dollar_obverse.jpg/500px-1796_dollar_obverse.jpg",
  "Gobrecht Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/NNC-US-1836-1%24-Gobrecht_dollar_%28plain_edge_%26_name%29.jpg/500px-NNC-US-1836-1%24-Gobrecht_dollar_%28plain_edge_%26_name%29.jpg",
  "American Silver Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/2022-american-eagle-silver-one-ounce-bullion-coin-obverse.png/500px-2022-american-eagle-silver-one-ounce-bullion-coin-obverse.png",
  "Kennedy Half Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/US_Half_Dollar_Obverse_2015.png/500px-US_Half_Dollar_Obverse_2015.png",
  "Franklin Half Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/64/Franklin_Half_1963_D_Obverse.png/500px-Franklin_Half_1963_D_Obverse.png",
  "Walking Liberty Half Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Walking_Liberty_Half_Dollar_1945D_Obverse.png/500px-Walking_Liberty_Half_Dollar_1945D_Obverse.png",
  "State Quarter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/2006_Quarter_Proof.png/500px-2006_Quarter_Proof.png",
  "America the Beautiful Quarter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f3/America_the_Beautiful_quarter_obverse_%28Philadeplhia%29.jpg/500px-America_the_Beautiful_quarter_obverse_%28Philadeplhia%29.jpg",
  "American Women Quarter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0f/2022_Washington_quarter_obverse.jpeg/500px-2022_Washington_quarter_obverse.jpeg",
  "Standing Liberty Quarter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7a/1916_Standing_Liberty_quarter_obverse_1.png/500px-1916_Standing_Liberty_quarter_obverse_1.png",
  "Mercury Dime": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0a/1943D_Mercury_Dime_obverse-cutout.png/500px-1943D_Mercury_Dime_obverse-cutout.png",
  "Roosevelt Dime": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/63/1996-S_dime_obverse.jpg/500px-1996-S_dime_obverse.jpg",
  "Barber Dime": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/02/1914_Barber_Dime_NGC_MS64plus_Obverse.png/500px-1914_Barber_Dime_NGC_MS64plus_Obverse.png",
  "Jefferson Nickel": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/US_Nickel_2013_Rev.png/500px-US_Nickel_2013_Rev.png",
  "Buffalo Nickel": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/Buffalo_nickel_obverse.png/500px-Buffalo_nickel_obverse.png",
  "Liberty Head Nickel": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/NNC-US-1883-5C-Liberty_Nickel_%28no_cents%29.jpg/500px-NNC-US-1883-5C-Liberty_Nickel_%28no_cents%29.jpg",
  "Shield Nickel": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Shield_nickel_obverse_by_Howard_Spindel.png/500px-Shield_nickel_obverse_by_Howard_Spindel.png",
  "Three Cent Nickel": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dc/NNC-US-1865-3C-Three-Cent%2C_Nickel.jpg/500px-NNC-US-1865-3C-Three-Cent%2C_Nickel.jpg",
  "Three Cent Silver": "https://upload.wikimedia.org/wikipedia/commons/d/dd/1851-O_3CS_%28obv%29.jpg",
  "Two Cent": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/60/1865_Two_Cent_Obverse.png/500px-1865_Two_Cent_Obverse.png",
  "Twenty Cent": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/1876-CC_20C_%28obv%29.jpg/500px-1876-CC_20C_%28obv%29.jpg",
  "Indian Head Penny": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/NNC-US-1859-1C-Indian_Head_Cent_%28wreath%29.jpg/500px-NNC-US-1859-1C-Indian_Head_Cent_%28wreath%29.jpg",
  "Flying Eagle Penny": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/NNC-US-1858-1C-Flying_Eagle_Cent.jpg/500px-NNC-US-1858-1C-Flying_Eagle_Cent.jpg",
  "Coronet Head Penny": "https://upload.wikimedia.org/wikipedia/commons/0/0e/1819_cent_obv.jpg",
  "Lincoln Memorial Penny": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/US_One_Cent_Obv.png/500px-US_One_Cent_Obv.png",
  "Lincoln Shield Penny": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/US_One_Cent_Obv.png/500px-US_One_Cent_Obv.png",
  "Braided Hair Half Cent": "https://upload.wikimedia.org/wikipedia/commons/3/3e/1851_half_cent_obv.jpg",
  "Gold Dollar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/NNC-US-1849-G%241-Liberty_head_%28Ty1%29.jpg/500px-NNC-US-1849-G%241-Liberty_head_%28Ty1%29.jpg",
  "Three Dollar Gold": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/97/NNC-US-1854-G%243-Indian_Princess_Head.jpg/500px-NNC-US-1854-G%243-Indian_Princess_Head.jpg",
  "Indian Head Quarter Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/NNC-US-1908-G%242%C2%BD-Indian_Head.jpg/500px-NNC-US-1908-G%242%C2%BD-Indian_Head.jpg",
  "Liberty Head Gold Double Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/NNC-US-1849-G%2420-Liberty_Head_%28Twenty_D.%29.jpg/500px-NNC-US-1849-G%2420-Liberty_Head_%28Twenty_D.%29.jpg",
  "Saint-Gaudens Gold Double Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/16/NNC-US-1907-G%2420-Saint_Gaudens_%28Arabic%29.jpg/500px-NNC-US-1907-G%2420-Saint_Gaudens_%28Arabic%29.jpg",
  "Draped Bust Gold Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5b/NNC-US-1795-G%2410-Turban_Head_%28small_eagle%29.jpg/500px-NNC-US-1795-G%2410-Turban_Head_%28small_eagle%29.jpg",
  "Classic Head Half Eagle": "https://upload.wikimedia.org/wikipedia/commons/0/0a/1835_half_eagle_obv.jpg",
  "$50 American Gold Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/65/Liberty_%2450_Obverse.png/500px-Liberty_%2450_Obverse.png",
  "$25 American Gold Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/65/Liberty_%2450_Obverse.png/500px-Liberty_%2450_Obverse.png",
  "$10 American Gold Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/65/Liberty_%2450_Obverse.png/500px-Liberty_%2450_Obverse.png",
  "$5 American Gold Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/65/Liberty_%2450_Obverse.png/500px-Liberty_%2450_Obverse.png",
  "$100 American Platinum Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Platinum_Obverse.png/500px-Platinum_Obverse.png",
  "$50 American Platinum Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Platinum_Obverse.png/500px-Platinum_Obverse.png",
  "$25 American Platinum Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Platinum_Obverse.png/500px-Platinum_Obverse.png",
  "$10 American Platinum Eagle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Platinum_Obverse.png/500px-Platinum_Obverse.png",
  "$50 Gold Buffalo": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/28/Buffalo_%2450_Obverse.png/500px-Buffalo_%2450_Obverse.png",
  "$25 Gold Buffalo": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/28/Buffalo_%2450_Obverse.png/500px-Buffalo_%2450_Obverse.png",
  "$10 Gold Buffalo": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/28/Buffalo_%2450_Obverse.png/500px-Buffalo_%2450_Obverse.png"
};
const fileOf = (u) => u.replace(/\/\d+px-[^/]+$/, "").split("/").pop();
const legoNo = (n) => (/#(\d{3,7})\b/.exec(n || "") || [])[1];

export function picFor(c) {
  if (c.image) return c;
  if (c.game === "lego") { const n = legoNo(c.name); return n ? { ...c, image: `https://images.brickset.com/sets/images/${n}-1.jpg`, pic_fit: true, pic_check: true } : c; }
  if (c.game === "coins") { const u = COINS[String(c.set || "").replace(/^Coins\s+/i, "")]; return u ? { ...c, image: u, pic_fit: true, pic_check: true, pic_credit: "https://commons.wikimedia.org/wiki/File:" + fileOf(u) } : c; }
  return c;
}

// A worked-out address can be missing (a very new set): drop that tile, or in search show its icon instead.
export function probePics(box, keep) {
  box.querySelectorAll("[data-probe]").forEach((el) => { const im = new Image();
    im.onerror = () => { if (keep) { el.style.backgroundImage = ""; el.classList.remove("fit"); } else el.closest(".xc")?.remove(); };
    im.src = el.dataset.probe; });
}
