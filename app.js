import { makeBackend, createSnap as snapInfo } from "./data.js";
import { ic, paintIcons } from "./icons.js";
import { canLiveScan, openScanner } from "./scan.js";
import { openSlabCheck } from "./slabcheck.js";
import { certHunt } from "./certhunt.js";
import { openCam, wireSwitch } from "./cams.js";
import { drawShop } from "./shop.js";
import * as W from "./wheel.js";
import { noWheelPrice } from "./stage.js";
import { answer as askAnswer, tryFor as askTry, invSearch } from "./ask.js";
import { allowance } from "./allowance.js";
import { copyToAccount } from "./tocloud.js";
import { orderOf, sameOrder, splitCost, dollars } from "./ordersplit.js";
import { shareMatches, planShared, sharedPatches, shares, sequential, markSets, englishTitle, setWord, nextTo } from "./sharedorder.js";
import { picFor, probePics } from "./explorepics.js";
import { priceConfidence } from "./confidence.js";
import { searchQ } from "./searchq.js";
import { planMerge, planUnmerge } from "./merge.js";
import { ownedBy } from "./explorematch.js";
import { needsCert, certProblem, dupeKey, findDupes } from "./checkrules.js";
import { drawMarket, listOnMarket } from "./market.js";
import { profit as gpProfit, PSA_TIERS } from "./gradepicks.js";

// ====================================================================== constants
const CATS = [
  ["", "Auto", "✨"], ["tcg", "TCG", "🃏"], ["sports_cards", "Sports cards", "⚾"], ["non_sports_cards", "Non-sports cards", "🎴"], ["comics", "Comics", "💥"], ["magazines", "Magazines", "📰"],
  ["coins", "Coins", "🪙"], ["video_games", "Games", "🎮"], ["toys", "Toys", "🧸"], ["funko", "Funko", "🎎"],
  ["lego", "LEGO", "🧱"], ["apparel", "Vintage / apparel", "👕"], ["sneakers", "Sneakers", "👟"], ["vinyl", "Vinyl", "💿"],
  ["movies", "Movies", "🎬"], ["memorabilia", "Memorabilia", "🏆"], ["autographs", "Autographs", "✍️"],
  ["watches", "Watches", "⌚"], ["currency", "Currency", "💵"], ["jewelry", "Jewelry", "💍"], ["stamps", "Stamps", "📮"],
  ["books", "Books", "📚"], ["art", "Art", "🖼"], ["other", "Other", "🔹"],
];
const CAT = Object.fromEntries(CATS.map(([k, l, e]) => [k, { l, e }]));
const SOURCES = [
  ["whatnot", "Whatnot"], ["ebay", "eBay"], ["tiktok", "TikTok Shop"], ["mercari", "Mercari"], ["facebook", "Facebook"],
  ["tcgplayer", "TCGplayer"], ["card_show", "Card show"], ["local_shop", "Local shop"], ["thrift", "Thrift"],
  ["garage_sale", "Garage sale"], ["estate_sale", "Estate sale"], ["retail", "Retail"], ["trade", "Trade"], ["other", "Other"],
];
const SRC = Object.fromEntries(SOURCES);
// "2026-12-20" -> "Dec 20" for text people read.
const niceDay = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || "")); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : String(d || ""); };
const SELL_ON = [["whatnot", "Whatnot"], ["ebay", "eBay"], ["tiktok", "TikTok Shop"], ["mercari", "Mercari"], ["facebook", "Facebook"], ["instagram", "Instagram"], ["card_show", "Card show"], ["in_store", "In store"], ["market", "Vault Market"], ["other", "Other"]];
const STATUS = [["in_hand", "In hand"], ["in_transit", "In transit"], ["listed", "Listed"], ["sold", "Sold"], ["all", "All"]];
const TILES = {
  package: [["label", "Shipping label", "front of the box", "truck"], ["slip", "Packing slip", "if there is one", "doc"], ["contents", "What's inside", "several items in one photo is fine", "box"]],
  hunt: [["front", "Cards laid out", "spread them face up, card numbers visible", "cards"], ["more", "More cards", "next batch (optional)", "cards"], ["more2", "More cards", "optional", "cards"]],
  check: [["front", "The item", "box, pack, slab, card, coin, shirt…", "search"], ["tag", "Close-up", "cert, barcode, set symbol, mint mark (optional)", "tag"]],
  item: [["front", "Front", "the whole item", "tag"], ["back", "Back", "optional · slab back, reverse", "cards"], ["tag", "Tag / close-up", "label, cert, mint mark, size tag", "search"]],
};

// ====================================================================== tiny helpers
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (v, d = 0) => (v == null || v === "" || isNaN(v) ? "—" : (v < 0 ? "-$" : "$") + Math.abs(Number(v)).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }));
const money2 = (v) => money(v, Number(v) % 1 ? 2 : 0);
// One rule everywhere: cost is red, value is green, and value under cost turns red with the loss as a minus.
const isUnder = (mkt, cost) => mkt != null && Number(cost) > 0 && Number(mkt) < Number(cost);
const valC = (mkt, cost) => (isUnder(mkt, cost) ? "under" : mkt == null ? "" : "val");
const lossTag = (mkt, cost) => (isUnder(mkt, cost) ? ` <small class="under lossn">${money2(+(mkt - cost).toFixed(2))}</small>` : "");
const num = (v) => (v == null || v === "" ? null : Number(String(v).replace(/[$,]/g, "")));
const fmtN = (v) => (v == null ? "—" : Number(v).toLocaleString());
const ago = (t) => { const s = (Date.now() - new Date(t)) / 1000; return s < 60 ? "just now" : s < 3600 ? Math.floor(s / 60) + "m ago" : s < 86400 ? Math.floor(s / 3600) + "h ago" : Math.floor(s / 86400) + "d ago"; };
function toast(msg, ms = 2400) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), ms); }
let sheetOnClose = null;
function openSheet(html, onMount, opts) {
  sheetOnClose = opts?.onClose || null;
  $("#sheetBody").innerHTML = html; paintIcons($("#sheet"));
  $("#scrim").classList.add("on"); $("#sheet").classList.add("on"); $("#sheet").scrollTop = 0;
  if (!history.state?.vdSheet) history.pushState({ vdSheet: 1 }, "");   // phone back button / swipe-back closes the sheet
  onMount?.($("#sheetBody"));
}
// ---------------------------------------------------------------- Ask: plain questions about the collection, answered on the phone (no AI)
const askLog = [];
function openAsk() {
  const row = (i) => `<button class="cur" data-id="${i.id}"><span>${esc(i.title || "Untitled")}${i.market > 0 ? ` <b class="num ${valC(i.market, i.cost)}">${money(i.market)}</b>` : ""}</span><small>${esc([i.set_name, i.grader && `${i.grader} ${i.grade ?? ""}`, i.status !== "in_hand" ? i.status.replace("_", " ") : ""].filter(Boolean).join(" · "))}</small></button>`;
  // R258: example questions in a "Try: ..." answer are tap-to-ask chips.
  const exT = (s) => /Try: /.test(s) ? esc(s).replace(/&quot;(.{2,60}?)&quot;/g, (_, x) => `<button type="button" class="askex" data-ex="${x}">${x}</button>`).replace(/<\/button>, (?=<button)/g, "</button>").replace(/<\/button>\. Say /, "</button><br>Say ") : esc(s);
  const draw = (r) => {
    if (!$("#askLog", r)) return;   // Ask was closed or replaced (e.g. after a Move finished saving)
    $("#askLog", r).innerHTML = askLog.map((m, k) => m.me ? `<div class="askme">${esc(m.text)}</div>`
      : `<div class="askbot">${exT(m.text)}${m.list?.length ? `<div class="asklist">${m.list.slice(0, m.all ? m.list.length : 40).map(row).join("")}</div>${!m.all && m.list.length > 40 ? `<button class="chip wsm" data-more="${k}" style="margin-top:6px">Show all ${fmtN(m.list.length)} (${fmtN(m.list.length - 40)} more)</button>` : ""}` : ""}${m.action && !m.done ? `<button class="btn small" data-act="${k}">${esc(m.action.label)}</button>` : m.done ? `<div class="sub">✓ ${esc(m.done)}</div>` : ""}</div>`).join("")
      || `<div class="askbot">${exT(askTry(""))}</div>`;
    $$("#askLog [data-ex]", r).forEach((b) => (b.onclick = () => { $("#askQ", r).value = b.dataset.ex; $("#askF", r).requestSubmit(); }));   // ask() lives in the sheet callback
    $$("#askLog .cur", r).forEach((b) => (b.onclick = () => itemSheet(b.dataset.id)));
    $$("#askLog [data-more]", r).forEach((b) => (b.onclick = () => { const s = $("#askLog", r).scrollTop; askLog[+b.dataset.more].all = true; draw(r); $("#askLog", r).scrollTop = s; }));
    $$("#askLog [data-act]", r).forEach((b) => (b.onclick = async () => {
      const m = askLog[b.dataset.act];
      if (m.action.open === "gradepicks") return be.gradePicks ? openGradePicks() : toast("Grade picks runs on the PC app for now");
      if (m.action.open === "checkup") return openCheckup(checkup(items.filter((i) => !i.owner && i.status === "in_hand")));
      b.disabled = true; b.textContent = "Moving…";
      const go = m.action.plan === "wheel" ? m.action.ids.filter((id) => { const x = items.find((y) => y.id === id); return !x || !W.needsOk(x); }) : m.action.ids, left = m.action.ids.length - go.length;
      for (const id of go) { const i = items.find((x) => x.id === id); if (i) await be.updateItem(id, { attributes: { ...(i.attributes || {}), plan: m.action.plan } }); }
      m.done = `Moved ${go.length}${left ? `. ${left} sequential left out: approve the set first` : ""}`; if (wheel) wheel.picks = null; await refresh(); draw(r);
    }));
    $("#askLog", r).scrollTop = 1e9;
  };
  openSheet(`<h2 style="margin:0 0 6px">Ask your vault</h2><div class="asklog" id="askLog"></div>
    <form id="askF" class="askf"><input id="askQ" placeholder="how many PSA 10s?" autocomplete="off" enterkeyhint="send"><button class="btn small">Ask</button></form>
    <div class="askchips">${["What's it all worth?", "Top 10", "What should I grade?", "Losing money?", "What needs fixing?", "What's in transit?", ...(moversData?.up.length + moversData?.down.length ? ["What moved?"] : [])].map((s) => `<button class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join("")}</div>`, (r) => {
    const ask = (q) => { if (!q.trim()) return; const a = askAnswer(q, items, new Date(), { collector: isCollector(), movers: moversData }); askLog.push({ me: true, text: q }, a); draw(r);
      // Not in your stuff? On the PC, look it up in today's price lists (free, no AI).
      if (a.lookup && be.exploreSearch) be.exploreSearch(a.lookup).then((found) => { if (!found?.length) return;
        askLog.push({ text: `Not yours yet. Today's price list: ${found.slice(0, 3).map((c) => `${c.name} (${c.set}) ${c.sealed ? "sealed" : "raw"} ${money2(c.loose)}${c.psa10 ? `, PSA 10 ${money(c.psa10)}` : ""}`).join("; ")}.` }); draw(r); }).catch(() => {}); };
    $("#askF", r).onsubmit = (e) => { e.preventDefault(); ask($("#askQ", r).value); $("#askQ", r).value = ""; };
    $$(".askchips .chip", r).forEach((c) => (c.onclick = () => ask(c.dataset.q)));
    draw(r);
  });
}
// ---------------------------------------------------------------- Check-up: free collection health checks (runs on the phone, no AI)
const plainTxt = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ");
function rankGames(games, list) {
  const hay = (list || []).filter((i) => !i.owner && i.status !== "sold").map((i) => ` ${plainTxt([i.brand, i.game, i.category, i.set_name].join(" "))} `);
  const n = (g) => { const w = plainTxt(g).trim(), alt = w.replace(/s$/, ""); return hay.filter((h) => h.includes(` ${w} `) || h.includes(` ${alt} `) || h.includes(` ${w.replace(/ /g, "")} `) || h.includes(` ${w.replace(/ /g, "_")} `)).length; };
  const score = new Map(games.map((g) => [g, n(g)]));
  return games.map((g, k) => [g, k]).sort((a, b) => score.get(b[0]) - score.get(a[0]) || a[1] - b[1]).map(([g]) => g);
}
// Explore "All": the list comes in blocks by game, so the first screen of a sideways row showed one game only.
// Deal one card per game in turn (each game keeps its own order).
function mixGames(pairs) {
  const by = new Map(); for (const p of pairs) { const g = p[0].game_name || ""; by.set(g, [...(by.get(g) || []), p]); }
  const lanes = [...by.values()], out = [];
  for (let r = 0; out.length < pairs.length; r++) for (const l of lanes) if (l[r]) out.push(l[r]);
  return out;
}
function checkup(list) {
  const { dupCert, dupGroups } = findDupes(list);
  // One row per late order (8 cards in one package = one thing to chase), oldest first is fine since value sorts later.
  function lateOrders() {
    const by = new Map();
    for (const i of items) if (!i.owner && i.status === "in_transit" && Date.now() - Date.parse(i.created_at || Date.now()) > 12 * 864e5) {
      const k = i.order_no || i.id; const g = by.get(k); if (g) g._late.n++; else by.set(k, { ...i, _late: { n: 1, days: Math.floor((Date.now() - Date.parse(i.created_at)) / 864e5) } });
    }
    return [...by.values()];
  }
  const dupMaybe = dupGroups.flat();
  const groups = [
    { k: "dupcert", short: "same cert", title: "Same cert number twice", why: "Usually one slab entered twice. Delete the extra. If you have two slabs with this number, check both with the grader.", items: dupCert },
    { k: "nograde", short: "no grade", title: "Slab with no grade saved", why: "It can only be priced as a raw card. Open it, pick the grader, type the grade and tap Save + price.",
      items: list.filter((i) => i.type === "slab" && !i.grade && i.status !== "sold") },
    { k: "noprice", short: "no price", title: "No market price", why: "Open it and tap a price match, or type the value.", items: list.filter((i) => !(("comp_market" in i ? i.comp_market : i.market) > 0)) },
    { k: "nocert", short: "no cert", title: "Slab with no cert number", why: "Add the cert so it can be verified and checked against stolen lists.", items: list.filter(needsCert) },
    { k: "badcert", short: "odd cert", title: "Cert number looks wrong", why: "Partial (digits covered or a ?) or the wrong shape for that grader, so it can't be verified or checked against stolen lists. Open it and type the full cert from the slab.", items: list.filter((i) => certProblem(i)) },
    { k: "stale", short: "old price", title: "Price over 30 days old", why: "Markets move. Open it and tap ↻ Refresh price before it goes in a wheel or a listing.",
      items: list.filter((i) => i.market > 0 && !i.price_locked && Date.now() - Date.parse(i.comps?.at || i.received_at || i.created_at || Date.now()) > 30 * 864e5) },
    { k: "shaky", short: "shaky price", title: "Shaky price on a $50+ item", why: "Only a few sales or a guess behind this price. Check real solds before it goes in a wheel spot or a listing.",
      items: list.filter((i) => i.market >= 50 && !i.price_locked && ["thin", "guess"].includes(priceConfidence(i).level)) },
    { k: "nophoto", short: "no photo", title: "No photo", why: "Buyers skip listings without photos.", items: list.filter((i) => !picOf(i)) },
    { k: "nocost", short: "no cost", title: "No cost entered", why: "Profit can't be counted without what you paid.", items: isCollector() ? [] : list.filter((i) => i.attributes?.plan !== "pc" && !(Number(i.cost_total) > 0)) },
    { k: "under", short: "under cost", title: "Worth less than you paid", why: "Market is 20%+ under what you paid. A huge gap is often a wrong price match: open it and fix the match. Otherwise hold it, or know the loss before it goes in a wheel or a listing.",
      items: isCollector() ? [] : list.filter((i) => i.attributes?.plan !== "pc" && Number(i.cost_total) > 0 && i.market > 0 && i.market * (i.qty || 1) < 0.8 * Number(i.cost_total) && Number(i.cost_total) - i.market * (i.qty || 1) >= 5) },
    { k: "late", short: "late package", title: "In transit 12+ days", why: "Check the tracking. If it's past the estimated delivery date, open an \"item didn't arrive\" request with the seller or platform before the window closes.",
      items: lateOrders() },
    { k: "dupmaybe", short: "maybe dupes", title: "Possible duplicates", why: "Same name, set, number and grade. Tap Merge to make one row with a quantity (nothing is deleted).", items: dupMaybe, groups: dupGroups },
  ];
  // Biggest value first, so a few minutes of fixing covers most of the money. Dupe groups keep their pairs together.
  const worth = (i) => (Number(i.market) || 0) * (i.qty || 1);
  for (const g of groups) if (!g.k.startsWith("dup")) g.items = [...g.items].sort((a, b) => worth(b) - worth(a));
  return { groups, total: new Set(groups.flatMap((g) => g.items.map((i) => i.id))).size };
}
// Grade picks: every raw card ranked by what grading makes at PSA Collectors Club prices. Free (local price list).
async function openGradePicks() {
  openSheet(`<h2 style="margin:0 0 4px">🎓 Grade picks</h2><div class="sub">Matching your raw cards to today's price list…</div>`);
  let list; try { list = await be.gradePicks(); } catch (e) { return toast(e.message); }
  let tier = localStorage.getItem("vi_psa_tier") || "bulk", showAll = false;
  const paint = () => {
    const t = PSA_TIERS[tier];
    const rows = list.filter((x) => x.match).flatMap((x) => Array.from({ length: Math.min(x.qty, 5) }, () => ({ ...x, ...gpProfit(x, tier) })))
      .sort((a, b) => (b.n10 ?? -1e9) - (a.n10 ?? -1e9));
    const good = rows.filter((x) => x.verdict === "safe" || x.verdict === "bet"), maybe = rows.filter((x) => x.verdict === "maybe");
    const shown = showAll ? rows : rows.filter((x) => x.verdict !== "no");
    const col = { safe: "#34d27f", bet: "#34d27f", maybe: "#f0c35a", no: "var(--dim)" };
    const tag = { safe: "pays even at a 9", bet: "10 bet", maybe: "only if perfect", no: "keep raw" };
    const m = (v) => (v == null ? "–" : (v < 0 ? "−$" : "+$") + Math.abs(v).toFixed(0));
    const batch = tier === "bulk"
      ? (good.length >= t.min ? `<b style="color:#34d27f">${good.length} strong cards: enough for a Bulk box</b>` : `<b>${good.length} strong${maybe.length ? ` + ${maybe.length} maybe` : ""}</b>: Bulk needs ${t.min}. ${good.length + maybe.length >= t.min ? "Filling it means sending maybes." : "Hold them or send at Value."}.`)
      : `<b>${good.length} strong cards</b> at Value: about ${money(good.length * (t.fee + t.ship))} in fees + shipping.`;
    $("#sheetBody").innerHTML = `<h2 style="margin:0 0 4px">🎓 Grade picks</h2>
      <div class="seg" style="margin:6px 0">${Object.entries(PSA_TIERS).map(([k, v]) => `<button class="${k === tier ? "on" : ""}" data-tier="${k}">${v.label}</button>`).join("")}</div>
      <div class="sub" style="margin-bottom:6px">${batch} Profit after the ${t.label.split(" ")[1]} fee, ~$${t.ship} shipping, 12% selling fee and the card's raw value. "Hit" = how often it must get a 10 to break even.</div>
      <div class="gpl">${shown.map((x) => `<button class="gpr" data-id="${x.id}"><span><b>${esc(x.title)}</b><small>${esc(x.match)}${x.sure ? "" : " · check match"}</small></span>
        <span class="gpn"><small>raw ${money(x.raw)} · 9 ${money(x.psa9)} · 10 ${money(x.psa10)}</small><b style="color:${col[x.verdict]}">${m(x.n9)} / ${m(x.n10)}</b>
        <small style="color:${col[x.verdict]}">${tag[x.verdict]}${x.be > 0 && x.be < 1 ? ` · hit ${Math.max(1, Math.round(x.be * 100))}%` : ""}</small></span></button>`).join("") || `<div class="empty"><b>Nothing worth grading</b>No raw card pays at these fees.</div>`}</div>
      ${rows.length > shown.length || showAll ? `<button class="chip" id="gpAll" style="margin-top:8px">${showAll ? "Hide keep-raw cards" : `Show ${rows.length - shown.length} keep-raw cards`}</button>` : ""}
      ${list.some((x) => !x.match) ? `<div class="sub" style="margin-top:8px">Not on the list: ${list.filter((x) => !x.match).map((x) => esc(x.title)).slice(0, 12).join(" · ")}</div>` : ""}`;
    $$("[data-tier]").forEach((b) => (b.onclick = () => { tier = b.dataset.tier; localStorage.setItem("vi_psa_tier", tier); paint(); }));
    $$(".gpr").forEach((b) => (b.onclick = () => itemSheet(b.dataset.id)));
    const all = $("#gpAll"); if (all) all.onclick = () => { showAll = !showAll; paint(); };
  };
  paint();
}
function fillCuReview() {   // "Prices to double-check" lived only in Store; show it where fixing happens
  be.priceReview?.(storeId).then((l) => { const el = $("#cuReview"); if (!el || !l?.length) return;
    el.innerHTML = `<button class="chip" id="cuRevBtn" style="margin:0 0 10px;border-color:#f0c35a;color:#f0c35a">💲 ${l.length} automatic price${l.length === 1 ? "" : "s"} to double-check ›</button>`;
    $("#cuRevBtn").onclick = () => reviewSheet(l); }).catch(() => {});
}
function openCheckup(cu) {
  setTimeout(fillCuReview, 0);
  // Groups you can fix right here with a number: what you paid (total for the row) or what it's worth.
  const quick = { nocost: "paid $", noprice: "worth $" }; let changed = false;
  openSheet(`<h2 style="margin:0 0 4px">🩺 Check-up</h2><div class="sub" style="margin-bottom:10px">Free checks on what's in hand. Tap an item to fix it.</div><div id="cuReview"></div>
    ${cu.groups.filter((g) => g.items.length).map((g) => `<details class="cug" ${g.items.length <= 6 ? "open" : ""}><summary><b>${esc(g.title)}</b> <span class="num">${g.items.length}</span></summary>
      <div class="sub" style="margin:2px 0 6px">${esc(g.why)}</div>
      ${g.groups ? g.groups.slice(0, 30).map((G, gi) => `<div class="cudg"><div class="cudh"><span>${G.length} copies</span><button class="cumb" data-merge="${gi}">Merge</button></div>
        ${G.map((i) => `<button class="cur" data-id="${i.id}"><span>${esc(i.title || "Untitled")}</span><small>${esc([i.sku, i.set_name, i.grader && `${i.grader} ${i.grade ?? ""}`, i.cost != null && `cost ${money2(i.cost)}`].filter(Boolean).join(" · "))}</small></button>`).join("")}</div>`).join("")
        + (g.groups.length > 30 ? `<div class="sub">+${g.groups.length - 30} more sets</div>` : "") : ""}
      ${g.groups ? "" : g.items.slice(0, quick[g.k] ? 200 : 60).map((i) => quick[g.k] ? `<div class="cuq"><button class="cur" data-id="${i.id}"><span>${esc(i.title || "Untitled")}</span><small>${esc([i.set_name, i.grader && `${i.grader} ${i.grade ?? ""}`, (i.qty || 1) > 1 && `qty ${i.qty}`, g.k === "nocost" && i.market > 0 && `mkt ${money(i.market)}`].filter(Boolean).join(" · "))}</small></button>
        <input class="cuin" data-q="${g.k}" data-id="${i.id}" inputmode="decimal" enterkeyhint="next" placeholder="${quick[g.k]}"></div>`
        : `<button class="cur" data-id="${i.id}"><span>${esc(i.title || "Untitled")}${i._late?.n > 1 ? ` <b class="num">+${i._late.n - 1} more</b>` : ""}</span><small>${esc((i._late
          ? [`${i._late.days} days`, i.order_no && `order ${i.order_no}`, i.seller]
          : [i.set_name, i.grader && `${i.grader} ${i.grade ?? ""}`, i.cert, g.k === "badcert" && certProblem(i)]).filter(Boolean).join(" · "))}</small></button>`).join("")}
      ${!g.groups && g.items.length > (quick[g.k] ? 200 : 60) ? `<div class="sub">+${g.items.length - (quick[g.k] ? 200 : 60)} more</div>` : ""}</details>`).join("") || `<div class="empty"><b>All clear</b>Nothing to fix.</div>`}`,
    (r) => {
      $$(".cur", r).forEach((b) => (b.onclick = () => itemSheet(b.dataset.id)));
      // Merge copies: keep the best one with the total qty and cost; the extras are marked "merged" (not deleted).
      const dg = cu.groups.find((g) => g.groups)?.groups || [];
      $$("[data-merge]", r).forEach((b) => (b.onclick = async () => {
        const m = planMerge(dg[b.dataset.merge]); if (!m) return;
        if (!confirm(`Merge ${m.extras.length + 1} copies of "${m.keep.title}" into one row (qty ${m.patch.qty})?${m.missingCost ? "\nSome copies had no cost, so the cost per unit will be lower than you paid for the others." : ""}\nThe extra rows are kept as "merged", not deleted.`)) return;
        b.disabled = true; b.textContent = "Merging…";
        try {
          await be.updateItem(m.keep.id, m.patch);
          for (const x of m.extras) await be.updateItem(x.id, x.patch);
          toast(`Merged into one row, qty ${m.patch.qty}`);
          await refresh(); openCheckup(checkup(items.filter((i) => !i.owner && i.status === "in_hand")));
        } catch (e) { toast(e.message); b.disabled = false; }
      }));
      // Quick fix: type a number, Enter (or leave the box) saves it and jumps to the next one.
      const ins = $$(".cuin", r);
      ins.forEach((el, k) => {
        const saveIt = async () => {
          const v = num(el.value); if (!(v >= 0) || el.value.trim() === "" || el.dataset.saved === el.value) return;
          const i = items.find((x) => x.id === el.dataset.id); if (!i) return;
          try {
            if (el.dataset.q === "nocost") await be.updateItem(i.id, { cost: Math.round((v / Math.max(i.qty || 1, 1)) * 100) / 100 });
            else if (be.fixPrice) await be.fixPrice(i.id, v); else await be.updateItem(i.id, { market: v });
            el.dataset.saved = el.value; el.classList.add("ok"); changed = true;
          } catch (e) { toast(e.message); }
        };
        el.onchange = saveIt;
        el.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); saveIt(); (ins[k + 1] || el).focus(); } };
      });
    }, { onClose: () => { if (changed) refresh(); } });
}
// ---------------------------------------------------------------- Explore (rising stars, sleepers, grading jumps, fun facts)
let exploreData = null;
let exploreAt = 0;
// Market context: what market.js needs from the app.
// A Market listing marked sold / traded: open Mark sold for the matching inventory item (by item id, else same grader + cert).
function sellFromListing(l, st) {
  const cert = String(l.cert || "").trim();
  const i = items.find((x) => l.item_id && x.id === l.item_id) || (cert && items.find((x) => String(x.cert || "").trim() === cert && String(x.grader || "").toLowerCase() === String(l.grader || "").toLowerCase()));
  if (!i || i.status === "sold" || i.owner) return false;
  sellSheet(i, null, null, { on: "market", price: st === "sold" ? l.price : null });
  return true;
}
const mkCtx = () => ({ mk: be.market, refreshMarket: () => { const b = $("#exploreBox > .xpane"); if (b?.dataset.mode === "market") drawMarket(b, mkCtx()); }, openSheet, closeSheet, toast, $, $$, picOf, items: () => items, sellFromListing,
  photoBlob: async (i) => { const u = picOf(i); if (!u) return null; const r = await fetch(u); return r.ok ? r.blob() : null; } });
async function drawExplore(quiet = false) {
  const top = $("#exploreTop") || Object.assign(document.createElement("div"), { id: "exploreTop", className: "seg" });
  if (!top.isConnected) $("#exploreBox").before(top);
  let xmode = localStorage.getItem("vi_xmode") || "trend";
  const noTrend = !be.explore; if (noTrend && xmode === "trend") xmode = "market";   // no price list in this build: no empty tab
  if (xmode === "shop" && isCollector()) xmode = noTrend ? "market" : "trend";   // collectors have Shop as its own tab
  top.innerHTML = `${noTrend ? "" : `<button class="${xmode === "trend" ? "on" : ""}" data-x="trend">🔥 Trending</button>`}<button class="${xmode === "market" ? "on" : ""}" data-x="market">🛒 Market</button>${isCollector() ? "" : `<button class="${xmode === "shop" ? "on" : ""}" data-x="shop">🏪 Shop</button>`}`;
  $$("[data-x]", top).forEach((b) => (b.onclick = () => { localStorage.setItem("vi_xmode", b.dataset.x); drawExplore(); }));
  // Each mode draws in its own pane: a slow load can't land on top of the mode you switched to.
  let box = $("#exploreBox > .xpane"); const fresh = box?.dataset.mode !== xmode;
  if (fresh) { box = Object.assign(document.createElement("div"), { className: "xpane" }); box.dataset.mode = xmode; $("#exploreBox").replaceChildren(box); }
  // Market and Shop redraw themselves; the 12s refresh must not wipe a search or a scrolled row.
  if (xmode === "market") return fresh || !quiet ? drawMarket(box, mkCtx()) : undefined;
  if (xmode === "shop") return fresh ? drawShop(box, { openSheet, closeSheet, toast, be, shrink }).catch((e) => { box.remove(); toast("Shop didn't load: " + e.message); }) : undefined;
  if (!be.explore) { box.innerHTML = `<div class="empty"><b>Nothing trending to show here</b>Market and Shop are open above.</div>`; return; }
  if (exploreData && exploreAt && Date.now() - exploreAt > 3 * 3600e3) exploreData = null;   // refresh a few times a day
  if (!exploreData) { exploreAt = Date.now(); box.innerHTML = `<div class="sub">Loading today's cards…</div>`; try { exploreData = await be.explore(); } catch (e) { box.innerHTML = `<div class="sub">Explore didn't load: ${esc(e.message)}</div>`; return; } }
  // Game chips: the games you collect most come first (ties keep the list's order).
  // Browse rows only show things with a picture; the rest are still in search.
  if (!exploreData.pics) { exploreData.pics = true; exploreData.sections = exploreData.sections.map((s) => ({ ...s, cards: s.cards.map(picFor).filter((c) => c.image) })).filter((s) => s.cards.length); }
  const d = exploreData; const games = rankGames([...new Set(d.sections.flatMap((s) => s.cards.map((c) => c.game_name)))], items);
  const sel = localStorage.getItem("vi_xgame") || "";
  const tile = (c, k, si) => `<button class="xc" data-s="${si}" data-k="${k}"><div class="xi${c.pic_fit ? " fit" : ""}"${c.pic_check ? ` data-probe="${esc(c.image)}"` : ""}${c.image ? ` style="background-image:url('${esc(c.image)}')"` : ""}>${c.image ? "" : c.icon || "🃏"}</div>
    <b>${esc(c.name.replace(/\s*\[(.*?)\]/g, " ($1)"))}</b><div class="xset">${esc(c.set)}</div><span class="xt ${/▲/.test(c.tag) ? "up" : /▼/.test(c.tag) ? "down" : ""}">${esc(c.tag)}</span>${ownedBy(c, items).length ? `<span class="xown">✓ yours</span>` : ""}</button>`;
  const html = `<div class="search" style="margin-bottom:8px">${ic("search")}<input class="in" id="xQ" placeholder="${be.exploreSearch ? "Search any collectible" : "Search these cards"}"></div>
    <div class="chips">${["", ...games].map((g) => `<button class="chip ${g === sel ? "on" : ""}" data-g="${esc(g)}">${g || "All"}</button>`).join("")}</div>
    ${d.sections.map((s, si) => { const cards = sel ? s.cards.map((c, k) => [c, k]).filter(([c]) => c.game_name === sel) : (s.only && s.key !== "coin-keys") ? [] : mixGames(s.cards.map((c, k) => [c, k]).filter(([c]) => !c.more)); return cards.length ? `<div class="xrow"><span class="xnav"><button data-dir="-1" aria-label="Back">‹</button><button data-dir="1" aria-label="More">›</button></span><h3>${esc(s.title)}</h3><div class="xs">${esc(s.sub)}</div>
      <div class="xscroll">${cards.map(([c, k]) => tile(c, k, si)).join("")}</div></div>` : ""; }).join("")}
    <div class="cpnote" style="margin-top:14px">PriceCharting · ${esc(niceDay(d.list_date))}</div>`;
  // Nothing changed since the last draw: leave the page alone, so rows keep their place mid-swipe.
  if (box._html === html && $("#xQ", box)) return;
  // Something changed (e.g. a new "yours" badge): redraw, then put every row and the search back.
  const keep = box._sel === sel && $("#xQ", box) ? { q: $("#xQ", box).value, focus: document.activeElement === $("#xQ", box), x: new Map($$(".xrow", box).filter((r) => !r.closest("#xAll")).map((r) => [$("h3", r).textContent, $(".xscroll", r).scrollLeft])) } : null;
  box.innerHTML = html; box._html = html; box._sel = sel; probePics(box);
  $$("[data-g]", box).forEach((b) => (b.onclick = () => { localStorage.setItem("vi_xgame", b.dataset.g); drawExplore(); }));
  $$(".xc", box).forEach((b) => (b.onclick = () => exploreCard(d.sections[+b.dataset.s].cards[+b.dataset.k])));
  $("#xQ", box).oninput = (e) => { const w = e.target.value.toLowerCase().split(/\s+/).filter(Boolean);
    $$(".xc", box).forEach((b) => { if (b.closest("#xAll")) return; const c = d.sections[+b.dataset.s].cards[+b.dataset.k]; b.hidden = !w.every((x) => `${c.name} ${c.set}`.toLowerCase().includes(x)); });
    $$(".xrow", box).forEach((r) => { if (!r.closest("#xAll")) r.hidden = !$$(".xc", r).some((b) => !b.hidden); });
    // PC server: also search every card in today's full price lists (debounced; nothing is paid).
    if (!be.exploreSearch) return;
    clearTimeout(xsT); const qv = e.target.value.trim(); const out = $("#xAll", box) || box.querySelector("#xQ").insertAdjacentElement("afterend", Object.assign(document.createElement("div"), { id: "xAll" }));
    if (qv.length < 3) { out.innerHTML = ""; return; }
    xsT = setTimeout(async () => { let found = []; try { found = (await be.exploreSearch(qv)).map(picFor); } catch { return; }
      if ($("#xQ", box)?.value.trim() !== qv) return;
      out.innerHTML = found.length ? `<div class="xrow"><span class="xnav"><button data-dir="-1" aria-label="Back">‹</button><button data-dir="1" aria-label="More">›</button></span><h3>🔎 Price list</h3><div class="xs">${found.length === 30 ? "Top 30 by sales. Add a set or number to narrow it." : `${found.length} found`}</div><div class="xscroll">${found.map((c, k) => tile(c, k, "a")).join("")}</div></div>` : `<div class="xs" style="margin:6px 0">Nothing matches "${esc(qv)}" in today's lists.</div>`;
      // Few or no hits: say what today's free lists cover, so a missing category doesn't look like "no such item".
      if (found.length < 5 && games?.length) out.insertAdjacentHTML("beforeend", `<div class="xs" style="margin:2px 0 8px">Today's price lists: ${games.map(esc).join(", ")}. Sports and non-sports cards aren't in them yet.</div>`);
      probePics(out, true);
      $$(".xc", out).forEach((b) => (b.onclick = () => exploreCard(found[+b.dataset.k]))); }, 300); };
  if (keep) {
    if (keep.q) { const q = $("#xQ", box); q.value = keep.q; q.oninput({ target: q }); if (keep.focus) q.focus({ preventScroll: true }); }
    $$(".xrow", box).forEach((r) => { const x = keep.x.get($("h3", r).textContent); if (x) $(".xscroll", r).scrollLeft = x; });
  }
}
// Sideways rows with a mouse: ‹ › buttons on Explore rows, and click-and-drag on any sideways strip.
document.addEventListener("click", (e) => { const b = e.target.closest?.(".xnav button"); if (!b) return;
  const s = $(".xscroll", b.closest(".xrow")); s.scrollBy({ left: +b.dataset.dir * s.clientWidth * 0.85, behavior: "smooth" }); });
document.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "mouse" || e.button) return;
  const s = e.target.closest?.(".xscroll,.chips,.mkmore,.mkph"); if (!s || s.scrollWidth <= s.clientWidth) return;
  const x0 = e.clientX, l0 = s.scrollLeft; let moved = false;
  const mv = (m) => { const dx = m.clientX - x0; if (!moved && Math.abs(dx) < 6) return; moved = true; s.classList.add("dragging"); s.scrollLeft = l0 - dx; };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); s.classList.remove("dragging");
    if (moved) { const stop = (c) => { c.stopPropagation(); c.preventDefault(); }; addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => removeEventListener("click", stop, true), 50); } };   // a drag is not a tap
  addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
});
document.addEventListener("dragstart", (e) => { if (e.target.closest?.(".xscroll,.chips,.mkmore,.mkph")) e.preventDefault(); });
let xsT = 0, moversData = null, moversAt = 0, moversIdx = null;
const moverOf = (id) => { if (!moversData) return null; moversIdx ||= new Map([...moversData.up, ...moversData.down].map((m) => [m.id, m])); const m = moversIdx.get(id); return m && Math.abs(m.change) >= 1 ? m : null; };   // ignore cent-level wiggles
function drawMovers(mv) {
  const d = moversData; const sum = (a) => a.reduce((s, m) => s + m.change, 0);
  mv.hidden = !d || !(d.up.length + d.down.length);
  if (mv.hidden) return;
  const net = sum(d.up) + sum(d.down);
  mv.innerHTML = `<span class="hi">${ic("chart")}</span><b>Movers</b><small class="num ${net >= 0 ? "up" : "down"}">${net >= 0 ? "+" : "−"}${money(Math.abs(net))} since ${esc(niceDay(d.since))}</small>`;
  mv.onclick = () => openSheet("", (r) => {
    const row = (m) => `<button class="cur" data-id="${m.id}"><span>${esc(m.title || "Untitled")} <b class="num" style="color:${m.change > 0 ? "var(--good,#3ecf8e)" : "var(--bad,#ff6b6b)"}">${m.change > 0 ? "+" : "−"}${money2(Math.abs(m.change))}</b></span><small>${esc([m.sku, m.grade === "Ungraded" ? "raw" : `grade ${m.grade}`, `${money2(m.from)} → ${money2(m.to)} (${m.pct > 0 ? "+" : ""}${m.pct}%)`, m.qty > 1 && `×${m.qty}`].filter(Boolean).join(" · "))}</small></button>`;
    r.innerHTML = `<h2 style="margin:0 0 4px">📈 Movers</h2><div class="sub">${esc(d.since)} → ${esc(d.to)}. Your saved prices don't change.</div>
      ${d.up.length ? `<h3 style="margin:14px 0 4px">Up</h3>${d.up.slice(0, 25).map(row).join("")}` : ""}
      ${d.down.length ? `<h3 style="margin:14px 0 4px">Down</h3>${d.down.slice(0, 25).map(row).join("")}` : ""}`;
    $$(".cur", r).forEach((b) => (b.onclick = () => itemSheet(b.dataset.id)));
  });
}
function exploreCard(c) {
  const mine = ownedBy(c, items);
  openSheet("", (r) => {
    r.innerHTML = `${c.image ? `<img class="xbig" src="${esc(c.image)}" alt="">` : ""}
      <h3 style="margin:10px 0 2px">${esc(c.name)}</h3><div class="sub">${esc(c.game_name)} · ${esc(c.set)}${c.release ? " · " + esc(c.release.slice(0, 4)) : ""}</div>${c.pic_credit ? `<a class="picby" href="${esc(c.pic_credit)}" target="_blank" rel="noopener">Example photo: Wikimedia Commons</a>` : ""}
      <div class="xlad"><div><span>RAW</span><b>${money2(c.loose)}</b></div><div><span>PSA 9</span><b>${c.psa9 ? money(c.psa9) : "–"}</b></div><div><span>PSA 10</span><b style="color:var(--gold)">${c.psa10 ? money(c.psa10) : "–"}</b></div></div>
      ${(c.facts || []).map((f, k) => `<div class="xfact">${k ? "💡" : "🤯"} ${k ? "" : "<b>Did you know?</b> "}${esc(f)}</div>`).join("")}
      <div class="xfact" style="background:var(--card);border-color:var(--line)">${mine.length ? `✅ You might have this: <b>${esc(mine[0].title)}</b>${mine.length > 1 ? ` and ${mine.length - 1} more` : ""}` : "Not in your vault yet. Keep an eye out in bulk and packs."}</div>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
        ${be.livePush ? `<button class="btn sec small" id="xLive">📺 Show on stream</button>` : ""}
        <a class="btn sec small" href="${esc(c.link)}" target="_blank" rel="noopener">See sales</a>
        <a class="btn sec small" href="https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(searchQ({ title: c.name.replace(/[\[\]]/g, ""), set_name: c.set }))}&LH_Sold=1&LH_Complete=1" target="_blank" rel="noopener">eBay solds</a></div>`;
    if ($("#xLive", r)) $("#xLive", r).onclick = async () => { try { await be.livePush({ title: c.name, sub: `${c.game_name} · ${c.set}`, img: c.image, price: c.loose,
      ladder: [{ label: "Raw", price: c.loose }, c.psa9 && { label: "PSA 9", price: c.psa9 }, c.psa10 && { label: "PSA 10", price: c.psa10 }].filter(Boolean) }, storeId); toast("On stream"); } catch (e) { toast(e.message); } };
  });
}

// ---------------------------------------------------------------- recent pulls (every wheel pull, good or not, on stream)
async function openPulls() {
  const list = await be.pullsGet(storeId).catch(() => []);
  openSheet("", (r) => {
    const draw = (rows) => {
      r.innerHTML = `<h3 style="margin:0 0 4px">Log a pull</h3><div class="cpnote">Every pull goes in the Recent Pulls column on your stream, not just the hits.</div>
        <div class="wline" style="margin-top:8px"><span>Spot</span><input class="in num" id="plS" inputmode="numeric" style="width:64px">
          <span>Buyer</span><input class="in" id="plB" style="width:130px"></div>
        <input class="in" id="plC" placeholder="What they got (e.g. Charizard ex PSA 9)" style="margin-top:8px">
        <div class="wline" style="margin-top:8px"><span>Value $ (only you see it)</span><input class="in num" id="plV" inputmode="decimal" style="width:80px">
          <label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" id="plH"> Big hit 🔥</label></div>
        <button class="btn" id="plGo" style="margin-top:10px">Add to stream</button>
        <div class="sec-t">Recent</div>${rows.slice().reverse().slice(0, 10).map((p) => `<div class="sub" style="padding:5px 0;border-top:1px solid var(--line)">${p.spot ? `#${p.spot} · ` : ""}<b>${esc(p.card || "Base pull")}</b>${p.by ? " · " + esc(p.by) : ""}${p.value != null ? " · " + money2(p.value) : ""}${p.hit ? " 🔥" : ""}</div>`).join("") || `<div class="sub">Nothing yet.</div>`}
        ${rows.length ? `<button class="chip" id="plClr" style="margin-top:8px">Clear the list</button>` : ""}`;
      $("#plGo", r).onclick = async () => { try { draw(await be.pullAdd({ spot: $("#plS", r).value, by: $("#plB", r).value, card: $("#plC", r).value, value: $("#plV", r).value, hit: $("#plH", r).checked }, storeId)); toast("On stream"); } catch (e) { toast(e.message); } };
      if ($("#plClr", r)) $("#plClr", r).onclick = async () => draw(await be.pullsClear(storeId));
    };
    draw(list);
  });
}

// ---------------------------------------------------------------- voice control (browser speech recognition: free, no AI)
// Say "Vault" then a command: "zoom in", "zoom out", "zoom 3", "top left", "cert", "full", "spot 22 hit by Mike", "chase cards Surging Sparks",
// "ticker off", "clear card". Runs the same controls as the buttons.
const VOICE = { rec: null, on: false, z: 1, x: 0.5, y: 0.5, log: [] };
const NUMW = { one: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const numIn = (s) => { const m = s.match(/\d+(\.\d+)?/); if (m) return +m[0]; const w = s.split(/\s+/).find((x) => NUMW[x]); return w ? NUMW[w] : null; };
async function voiceCommand(raw) {
  const s = raw.toLowerCase().replace(/[^a-z0-9. ]/g, " ").replace(/\s+/g, " ").trim().replace(/^(hey |okay |ok )?(vault|vaults|bolt|volt|fault)\s*/, "");
  const cam = localStorage.getItem("vi_zoomcam");
  const zoom = async () => { if (!cam) return "Pick your camera once in Camera zoom first"; const r = await be.obsZoom(cam, VOICE.z, VOICE.x, VOICE.y); return `${r.zoom}x ${r.sharp === "full HD" ? "" : "(" + r.sharp + ")"}`; };
  const SPOTS = { "top left": [0.2, 0.2], "upper left": [0.2, 0.2], "top right": [0.8, 0.2], "upper right": [0.8, 0.2], "bottom left": [0.2, 0.8], "lower left": [0.2, 0.8],
    "bottom right": [0.8, 0.8], "lower right": [0.8, 0.8], "top": [0.5, 0.2], "label": [0.5, 0.15], "cert": [0.5, 0.15], "bottom": [0.5, 0.8], "left": [0.2, 0.5], "right": [0.8, 0.5], "center": [0.5, 0.5], "middle": [0.5, 0.5] };
  if (/\b(zoom out|full|reset|whole thing|all the way out)\b/.test(s) && !/zoom out (a|one) /.test(s)) { if (/zoom out/.test(s) && VOICE.z > 1.5) VOICE.z = Math.max(1, VOICE.z - 1); else { VOICE.z = 1; VOICE.x = VOICE.y = 0.5; } return "Zoom " + await zoom(); }
  if (/\bzoom\b/.test(s) && numIn(s.replace(/zoom/, ""))) { VOICE.z = Math.max(1, Math.min(4, numIn(s.replace(/zoom/, "")))); return "Zoom " + await zoom(); }
  if (/\b(zoom in|closer|enhance)\b/.test(s)) { VOICE.z = Math.min(4, VOICE.z + 1); return "Zoom " + await zoom(); }
  const spot = Object.keys(SPOTS).find((k) => new RegExp(`\\b${k}\\b`).test(s));
  if (spot && !/\b(spot|chase|ticker)\b/.test(s)) { [VOICE.x, VOICE.y] = SPOTS[spot]; if (VOICE.z < 2) VOICE.z = 2; return `${spot}: ` + await zoom(); }
  const sp = s.match(/\bspot (\w+)/);
  if (sp && /\b(hit|won|landed|got|pulled)\b|\bspot \w+$/.test(s)) { const n = numIn(sp[1]) ?? numIn(s); if (!n) return "Which spot number?"; const by = (s.match(/\b(?:by|for|to) (.+)$/) || [])[1] || "";
    const r = await be.chaseSpot(n, by, storeId); return r.hit ? `HIT: ${r.card}${by ? " for " + by : ""}` : `Spot ${n}: no chase card on it`; }
  if (/\b(ticker|chase cards?) (off|stop|done)\b|\bstop (the )?(ticker|chase)/.test(s)) { await be.tickerOff(); return "Chase ticker off"; }
  const ch = s.match(/\bchase cards?(?: for)? (.+)$/);
  if (ch) { const t = await be.tickerOn(ch[1]); return `Chase ticker on: ${t.set}`; }
  if (/\b(clear|hide)( the)? card\b|\bclear (the )?screen\b/.test(s)) { await be.liveClear?.(); return "Card cleared"; }
  return null;
}
function openVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const draw = (r) => {
    r.innerHTML = `<h3 style="margin:0 0 6px">Voice control</h3>
      ${SR ? "" : `<div class="cpnote bad">This browser can't listen. Use Chrome or Edge on the PC (localhost link), or Safari on the secure app link.</div>`}
      <button class="btn ${VOICE.on ? "" : "sec"}" id="vcGo">${VOICE.on ? "🔴 Listening… tap to stop" : "🎙 Start listening"}</button>
      <div class="cpnote" style="margin-top:8px">Say <b>"Vault"</b> then: <b>zoom in</b> · <b>zoom out</b> · <b>zoom 3</b> · <b>top left</b> · <b>cert</b> · <b>full</b> · <b>spot 22 hit by Mike</b> · <b>chase cards Surging Sparks</b> · <b>ticker off</b> · <b>clear card</b></div>
      <div id="vcLog" style="margin-top:8px;font-size:13px">${VOICE.log.slice(-8).reverse().map((l) => `<div style="padding:3px 0;border-bottom:1px solid var(--line)">${esc(l)}</div>`).join("")}</div>`;
    $("#vcGo", r).onclick = () => { VOICE.on ? stop() : start(); draw(r); };
  };
  const say = (t) => { VOICE.log.push(t); const r = $("#vcLog"); if (r) draw($("#sheetBody")); };
  const start = () => {
    if (!SR) return; const rec = new SR(); VOICE.rec = rec; VOICE.on = true;
    rec.lang = "en-US"; rec.continuous = true; rec.interimResults = false;
    rec.onresult = async (e) => { const t = e.results[e.results.length - 1][0].transcript.trim();
      if (!/\b(vault|vaults|volt|bolt|fault)\b/i.test(t)) return;
      try { const out = await voiceCommand(t); say(`"${t}" → ${out || "didn't catch a command"}`); } catch (er) { say(`"${t}" → ${er.message}`); } };
    rec.onend = () => { if (VOICE.on) { try { rec.start(); } catch { /* restarting */ } } };
    rec.onerror = (e) => { if (e.error === "not-allowed") { VOICE.on = false; say("Microphone blocked: allow the mic for this page"); } };
    try { rec.start(); say("Listening… say \"Vault zoom in\""); } catch (er) { say(er.message); }
  };
  const stop = () => { VOICE.on = false; try { VOICE.rec?.stop(); } catch { /* */ } say("Stopped"); };
  openSheet("", (r) => draw(r));
}
// ---------------------------------------------------------------- pack chase ticker (OBS overlay at /ticker.html)
async function openTicker(preset) {
  const cur = await be.tickerGet().catch(() => ({ on: false }));
  const lastPack = snaps.flatMap((s) => (s.read?.items || []).filter((it) => ["pack", "sealed"].includes(it.kind) && it.set_name).map((it) => ({ set: it.set_name, title: it.title, at: s.created_at }))).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  const draw = (r, msg = "") => {
    r.innerHTML = `<h3 style="margin:0 0 6px">Pack chase ticker</h3>
      <div class="cpnote">${cur.on ? `On stream now: <b>${esc(cur.set)}</b> (${cur.cards.length} cards)` : "Before you rip a pack: pick its set and the chase cards scroll across the top of your stream with their raw price."}</div>
      ${lastPack ? `<button class="btn sec" id="tkLast" style="margin:8px 0">Use the pack you just scanned: ${esc(lastPack.set)}</button>` : ""}
      <input id="tkQ" placeholder="Set name (e.g. Prismatic Evolutions, OP-09, Japanese 151)" value="${esc(preset || "")}" style="margin-top:6px">
      <div id="tkRes" style="margin-top:6px"></div>
      ${cur.on ? `<button class="btn ghost" id="tkOff" style="margin-top:10px">Take it off the stream</button>` : ""}
      <div class="cpnote" id="tkMsg">${esc(msg)}</div>`;
    const find = async () => { const q = $("#tkQ", r).value.trim(); const res = $("#tkRes", r); if (q.length < 3) { res.innerHTML = ""; return; }
      const x = await be.findSets(q).catch((e) => ({ sets: [], note: e.message }));
      res.innerHTML = x.sets.length ? x.sets.map((s) => `<button class="btn sec sm" data-set="${esc(s.set)}" data-g="${esc(x.game)}" style="display:block;width:100%;text-align:left;margin-top:4px">${esc(s.set)} <span style="opacity:.6">· ${s.cards} cards</span></button>`).join("") : `<div class="cpnote">${esc(x.note || "No set found. Try fewer words.")}</div>`;
      $$("[data-set]", res).forEach((b) => b.onclick = () => go(b.dataset.set, b.dataset.g)); };
    let tmr; $("#tkQ", r).oninput = () => { clearTimeout(tmr); tmr = setTimeout(find, 250); }; if (preset) find();
    if ($("#tkLast", r)) $("#tkLast", r).onclick = () => go(lastPack.set);
    if ($("#tkOff", r)) $("#tkOff", r).onclick = async () => { Object.assign(cur, await be.tickerOff()); draw(r, "Off the stream"); };
  };
  const go = async (set, game) => { try { Object.assign(cur, await be.tickerOn(set, game)); draw($("#sheetBody"), `✓ Scrolling on stream: ${cur.cards.slice(0, 3).map((c) => `${c.name} ${money2(c.loose)}`).join(" · ")}…`); } catch (e) { draw($("#sheetBody"), e.message); } };
  openSheet("", (r) => draw(r));
}
// ---------------------------------------------------------------- camera zoom (digital, through OBS)
async function openZoom() {
  let cams = [], scene = "", err = "";
  try { const r = await be.obsCams(); cams = r.cams; scene = r.scene; } catch (e) { err = e.message; }
  let cam = localStorage.getItem("vi_zoomcam"); if (!cams.includes(cam)) cam = cams[0] || "";
  let z = 1, x = 0.5, y = 0.5;
  const go = async () => { const m = $("#zMsg"); try { const r = await be.obsZoom(cam, z, x, y); m.textContent = `${r.zoom}x on ${r.source} · ${r.camera} camera · ${r.sharp}`; m.classList.toggle("bad", /soft/.test(r.sharp)); } catch (e) { m.textContent = e.message; m.classList.add("bad"); } };
  const spots = [["↖", 0.2, 0.2], ["↑", 0.5, 0.2], ["↗", 0.8, 0.2], ["←", 0.2, 0.5], ["●", 0.5, 0.5], ["→", 0.8, 0.5], ["↙", 0.2, 0.8], ["↓", 0.5, 0.8], ["↘", 0.8, 0.8]];
  openSheet(`<h3 style="margin:0 0 6px">Camera zoom</h3>
    ${err ? `<div class="cpnote bad">${esc(err)}</div>` : !cams.length ? `<div class="cpnote bad">No camera in the live scene (${esc(scene)}). Switch OBS to a scene with your camera.</div>` : `
    <div class="cpnote">Live scene: ${esc(scene)}</div>
    <div class="chips" id="zCam">${cams.map((c) => `<button class="chip ${c === cam ? "on" : ""}" data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div>
    <div class="chips" id="zLvl" style="margin-top:8px">${[1, 1.5, 2, 3, 4].map((n) => `<button class="chip ${n === 1 ? "on" : ""}" data-z="${n}">${n}x</button>`).join("")}</div>
    <div style="display:grid;grid-template-columns:repeat(3,64px);gap:6px;margin:10px 0">${spots.map(([l, sx, sy]) => `<button class="btn sm ${l === "●" ? "" : "ghost"}" data-x="${sx}" data-y="${sy}">${l}</button>`).join("")}</div>
    <div class="cpnote" id="zMsg">Pick how close, then where. 1x = full picture.</div>`}`, (r) => {
    $$("#zCam .chip", r).forEach((b) => b.onclick = () => { cam = b.dataset.c; localStorage.setItem("vi_zoomcam", cam); $$("#zCam .chip", r).forEach((c) => c.classList.toggle("on", c === b)); go(); });
    $$("#zLvl .chip", r).forEach((b) => b.onclick = () => { z = +b.dataset.z; if (z === 1) { x = 0.5; y = 0.5; } $$("#zLvl .chip", r).forEach((c) => c.classList.toggle("on", c === b)); go(); });
    $$("[data-x]", r).forEach((b) => b.onclick = () => { x = +b.dataset.x; y = +b.dataset.y; if (z === 1) { z = 2; $$("#zLvl .chip", r).forEach((c) => c.classList.toggle("on", c.dataset.z === "2")); } go(); });
  });
}
// ---------------------------------------------------------------- chase board (OBS overlay at /chase.html)
async function openChase() {
  let b = await be.chaseGet(storeId);
  const online = be.stageLink ? await be.stageLink(storeId, "chase.html") : "";
  const link = (lay) => online ? `${online}&layout=${lay}` : `${location.origin}/chase.html?layout=${lay}`;
  const save = async () => { b = await be.chaseSave(b, storeId); draw(); };
  const imgOf = (it) => it.attributes?.img_official?.url || it.card_pick?.image || (firstPhoto(it) ? (online ? urls[firstPhoto(it)] || "" : `/api/photo/${firstPhoto(it)}`) : "");
  const draw = () => {
    const r = $("#sheetBody"); const left = b.items.filter((x) => !x.hit).length;
    r.innerHTML = `<h3 style="margin:0 0 6px">Chase board</h3>
      <div class="cpnote">${b.items.length ? `${left} of ${b.items.length} still up` : "Add the chase cards for this break or wheel. Tap one when it's pulled. Viewers never see prices."}</div>
      <div style="display:flex;gap:8px;margin:8px 0"><input id="chT" value="${esc(b.title)}" placeholder="Board title" style="flex:1"><input id="chN" value="${esc(b.note)}" placeholder="Note (no prices)" style="flex:1"></div>
      <div class="cpgrid">${b.items.map((x) => `<div class="cpc ${x.hit ? "" : "ex"}" style="position:relative${x.hit ? ";opacity:.55" : ""}">
        ${x.img ? `<img src="${esc(x.img)}" alt="">` : `<div style="aspect-ratio:5/7;display:grid;place-items:center;font-size:30px">🃏</div>`}
        <small>${esc(x.title)}${x.value != null ? ` · ${money(x.value)}` : ""}</small>
        <input data-spots="${esc(x.id)}" value="${esc(x.spots || "")}" placeholder="Wheel spot #s (e.g. 22 or 1-3)" style="font-size:11px;padding:4px 6px;margin-top:4px">
        ${x.hit ? `<b style="position:absolute;top:30%;left:8%;right:8%;text-align:center;background:#e5484d;color:#fff;border-radius:6px;transform:rotate(-12deg)">HIT${x.hit_by ? " · " + esc(x.hit_by) : ""}</b>` : ""}
        <div style="display:flex;gap:4px;margin-top:4px"><button class="btn sm" data-hit="${esc(x.id)}" style="flex:1">${x.hit ? "Undo" : "HIT"}</button><button class="btn sm ghost" data-del="${esc(x.id)}">✕</button></div></div>`).join("")}</div>
      <h4 style="margin:14px 0 6px">Add a card</h4>
      <input id="chQ" placeholder="Search your inventory (name, set, SKU)">
      <div id="chRes" class="cpgrid" style="margin-top:6px"></div>
      <div style="display:flex;gap:6px;margin-top:8px"><input id="chMan" placeholder="Or type a card name" style="flex:1 1 auto;min-width:0"><input id="chVal" placeholder="$ (private)" inputmode="decimal" style="flex:none;width:96px"><button class="btn sm" id="chAdd">Add</button></div>
      <h4 style="margin:16px 0 6px">Put it on your stream</h4>
      ${be.obsSetup ? `<button class="btn" id="obsGo" style="margin-bottom:6px">Set up my OBS for me</button><div class="cpnote" id="obsMsg">Open OBS first. Adds the chase board and the card price pop-up to your LIVE scenes. Your scenes, Stream Deck buttons and hotkeys stay as they are.</div>` : ""}
      <div class="cpnote">In OBS: <b>+ (Sources) → Browser</b>, paste the link, set 1920 × 1080. Background is see-through.</div>
      ${[["wall", "Back-wall TV (big grid)"], ["side", "Side of the stream"], ["bar", "Bottom bar"]].map(([k, l]) => `<div style="display:flex;gap:6px;align-items:center;margin-top:6px"><span style="flex:1 1 auto;min-width:0;font-size:13px">${l}</span><button class="btn sm" data-copy="${k}">Copy link</button><button class="btn sm ghost" data-open="${k}">Preview</button></div>`).join("")}
      <div style="display:flex;gap:8px;margin-top:14px"><button class="btn ghost" id="chReset">Clear all hits</button><button class="btn ghost" id="chClear">New board</button></div>`;
    const commit = () => { b.title = $("#chT", r).value; b.note = $("#chN", r).value; };
    $("#chT", r).onchange = $("#chN", r).onchange = async () => { commit(); await save(); };
    r.querySelectorAll("[data-hit]").forEach((el) => el.onclick = async () => {
      const x = b.items.find((i) => i.id === el.dataset.hit); const by = x.hit ? "" : (prompt("Who pulled it? (optional)") || "");
      b = await be.chaseHit(x.id, !x.hit, by, storeId); draw(); });
    r.querySelectorAll("[data-spots]").forEach((el) => el.onchange = async () => { b.items.find((i) => i.id === el.dataset.spots).spots = el.value; await save(); });
    r.querySelectorAll("[data-del]").forEach((el) => el.onclick = async () => { b.items = b.items.filter((i) => i.id !== el.dataset.del); await save(); });
    r.querySelectorAll("[data-copy]").forEach((el) => el.onclick = async () => { try { await navigator.clipboard.writeText(link(el.dataset.copy)); toast("Link copied: paste it in OBS"); } catch { prompt("Copy this link into OBS", link(el.dataset.copy)); } });
    r.querySelectorAll("[data-open]").forEach((el) => el.onclick = () => window.open(link(el.dataset.open), "_blank"));
    $("#chAdd", r).onclick = async () => { const n = $("#chMan", r).value.trim(); if (!n) return; commit(); b.items.push({ title: n, value: $("#chVal", r).value.replace(/[$,]/g, "") || null }); await save(); };
    if ($("#obsGo", r)) $("#obsGo", r).onclick = async () => { const m = $("#obsMsg", r); m.textContent = "Connecting to OBS…"; m.classList.remove("bad");
      try { const x = await be.obsSetup(); m.innerHTML = `✓ OBS is set up (${esc(x.scenes.join(", "))}).<br>${x.done.map(esc).join("<br>")}`; } catch (e) { m.textContent = e.message; m.classList.add("bad"); } };
    $("#chReset", r).onclick = async () => { b.items.forEach((x) => { x.hit = false; x.hit_by = ""; x.hit_at = null; }); await save(); };
    $("#chClear", r).onclick = async () => { if (confirm("Start a new empty board?")) { b = { title: "Chase board", note: "", items: [] }; await save(); } };
    $("#chQ", r).oninput = () => {
      const q = $("#chQ", r).value.trim().toLowerCase(); const res = $("#chRes", r);
      if (q.length < 2) { res.innerHTML = ""; return; }
      const hits = (items || []).filter((i) => !["sold", "cancelled"].includes(i.status) && `${i.title} ${i.set_name || ""} ${i.sku || ""} ${i.grader || ""} ${i.grade || ""}`.toLowerCase().includes(q)).slice(0, 12);
      res.innerHTML = hits.map((i) => `<button class="cpc" data-add="${esc(i.id)}">${imgOf(i) ? `<img src="${esc(imgOf(i))}" alt="">` : ""}<small>${esc(i.title)} ${esc([i.grader, i.grade].filter(Boolean).join(" "))}${i.market ? " · " + money(i.market) : ""}</small></button>`).join("") || `<div class="cpnote">Nothing found</div>`;
      res.querySelectorAll("[data-add]").forEach((el) => el.onclick = async () => {
        const i = items.find((x) => x.id === el.dataset.add); commit();
        b.items.push({ item_id: i.id, title: i.title, sub: [i.set_name, [i.grader, i.grade].filter(Boolean).join(" ")].filter(Boolean).join(" · "), img: online ? await boardPic(imgOf(i)) : imgOf(i), value: i.market ?? null }); await save();
      });
    };
  };
  openSheet("", () => draw());
}
// Online, your own photos are private links that expire: send the overlay a small copy instead. Public card pictures go as they are.
const boardPic = (u) => !u || !/\/storage\/v1\//.test(u) ? Promise.resolve(u || "") : new Promise((ok) => {
  const im = new Image(); im.crossOrigin = "anonymous"; im.onerror = () => ok("");
  im.onload = () => { try { const c = document.createElement("canvas"); c.width = 150; c.height = Math.min(230, Math.round(150 * im.height / im.width)); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL("image/jpeg", 0.55)); } catch { ok(""); } };
  im.src = u + (u.includes("?") ? "&" : "?") + "board=1"; });
// Main photo, else the first saved photo (older items keep theirs only in the photos list).
const firstPhoto = (i) => i?.photo_path || (Array.isArray(i?.photos) ? i.photos.find((p) => typeof p === "string" && p) : "") || "";
// Your own photo first. A stock picture only when there isn't one, or when one photo covers several items.
let photoUse = { of: null, n: new Map() };
function picOf(i) {
  if (photoUse.of !== items) { const n = new Map(); for (const x of items) { const p = firstPhoto(x); if (p) n.set(p, (n.get(p) || 0) + 1); } photoUse = { of: items, n }; }
  const p = firstPhoto(i), own = (p && urls[p]) || "", stock = i?.attributes?.img_official?.url || "";
  return own && !(stock && photoUse.n.get(p) > 1) ? own : stock || own;
}
let sheetPopSkip = false;
function closeSheet(fromBack) {
  $("#scrim").classList.remove("on"); $("#sheet").classList.remove("on"); const f = sheetOnClose; sheetOnClose = null; f?.();
  if (fromBack !== true && history.state?.vdSheet) { sheetPopSkip = true; history.back(); }   // drop the entry the sheet added
}
window.addEventListener("popstate", () => {
  const open = $("#sheet")?.classList.contains("on");
  if (sheetPopSkip) { sheetPopSkip = false; if (open) history.pushState({ vdSheet: 1 }, ""); return; }   // a new sheet opened right after closing one
  if (open) closeSheet(true);
});
// Escape closes the open sheet (PC / keyboard).
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#sheet")?.classList.contains("on")) { e.preventDefault(); closeSheet(); } });
$("#scrim").onclick = closeSheet;
// Photo source: "camera" opens the camera straight away; "library" lets iOS offer Photos / Files (DSLR via AirDrop, microscope apps).
const CAP = () => (localStorage.getItem("vi_camsrc") === "library" ? "" : `capture="environment"`);
// Keep photos big enough to zoom on a mint mark (2600 px), but under ~3.5 MB so the AI read accepts them.
async function shrinkFit(file) {
  for (const [max, q] of [[2600, 0.9], [2000, 0.86], [1600, 0.82]]) { const b = await shrink(file, max, q); if (b.size < 3.5e6) return b; }
  return shrink(file, 1280, 0.8);
}
function shrink(file, max = 1600, q = 0.86) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read photo"))), "image/jpeg", q);
    };
    img.onerror = () => rej(new Error("Couldn't read photo")); img.src = URL.createObjectURL(file);
  });
}

// ====================================================================== state
const cfg = window.VI_CONFIG || {};
let be, storeId = localStorage.getItem("vi_store") || "", stores = [];
let snaps = [], items = [], shows = [], urls = {}, mergedItems = [];
const snap = { mode: "package", cat: "", src: "", shots: {}, extras: [], orders: [], how: "order" };
// How'd you get it? (package mode). Each changes the photo slots and how cost is handled.
const HOW = {
  order: { l: "📦 Online order", s: "label + each order", unit: "Order", add: "+ Another order in this box" },
  receipt: { l: "🧾 Store / show", s: "receipt + each item", unit: "Item", add: "+ Another item from this receipt" },
  collection: { l: "🏠 Old collection", s: "$0, adopted in", unit: "Item", add: "+ Another item" },
  free: { l: "🎁 Free / extra", s: "$0 giveaway", unit: "Item", add: "+ Another item" },
};
const pkgDefs = () => snap.how === "order" ? TILES.package
  : [...(snap.how === "receipt" ? [["receipt", "Receipt", "prices + store", "doc"]] : []), ["contents", "Item 1", "the item", "tag"]];
// Small "+ Back" button inside an item photo (optional back / reverse of the same item).
const backBtn = (key, back) => back
  ? `<span class="backthumb"><img src="${back.url}" alt="">Back<button data-xb="${key}">✕</button></span>`
  : `<label class="backadd">+ Back<input type="file" accept="image/*" ${CAP()} data-back="${key}"></label>`;
const photoCap = (k) => /_back$/.test(k) ? photoCap(k.replace(/_back$/, "")) + " (back)" : k === "label" ? "Label" : k === "slip" ? "Packing slip" : k === "receipt" ? "Receipt" : k === "contents" ? "Inside"
  : /_order\d+$/.test(k) ? "Order " + k.match(/\d+$/)[0] : /_item\d+$/.test(k) ? "Item " + k.match(/\d+$/)[0] : k;
const inv = { status: "in_hand", cat: "all", q: "", plan: "all", sort: localStorage.getItem("vi_sort") || "new" };
// Row worth and gain count the whole row (qty); sold rows use the sale price. Unpriced rows go last.
const rowWorth = (i) => i.status === "sold" ? Number(i.sold_price) || 0 : (Number(i.market) || 0) * Math.max(Number(i.qty) || 1, 1);
const gainOf = (i) => !(Number(i.cost_total) > 0) || (i.worth_lifted && i.comp_market == null) ? null : rowWorth(i) - i.cost_total;
// Newest = when it arrived or was logged, so an order checked in today sits with today's items (and next to its box-mates).
const freshAt = (i) => { const c = String(i.created_at || ""), r = String(i.received_at || ""); const s = i.checked_in_by && snaps.find((x) => x.id === i.checked_in_by)?.done_at; return s || (r > c.slice(0, 10) ? r + "T12" : c); };
const SORTS = { new: (a, b) => freshAt(b).localeCompare(freshAt(a)), val: (a, b) => rowWorth(b) - rowWorth(a), low: (a, b) => (a.market == null) - (b.market == null) || rowWorth(a) - rowWorth(b),
  // Gain is unknown with no cost entered or only a value floor: those go last instead of counting the whole worth as gain.
  gain: (a, b) => (gainOf(a) == null) - (gainOf(b) == null) || (gainOf(b) ?? 0) - (gainOf(a) ?? 0),
  loss: (a, b) => (gainOf(a) == null) - (gainOf(b) == null) || (gainOf(a) ?? 0) - (gainOf(b) ?? 0),
  name: (a, b) => String(a.title || "").localeCompare(String(b.title || "")) };
let openShowId = null, reading = new Set();

// ====================================================================== boot + gate

// ====================================================================== drafts (survive a refresh)
// Snap screen: photos (blobs) + chips + fields go to IndexedDB. Tab and swipe edits go to localStorage.
const FIELDS = ["hint", "cost", "pQty", "pLoc", "pCond", "pOrd"];
const idb = () => new Promise((res, rej) => { const r = indexedDB.open("vault-intake-draft", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbDo = async (mode, fn) => { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction("kv", mode); const q = fn(t.objectStore("kv")); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
let draftT = null, draftReady = false;
// iOS Safari can lose the data of a Blob kept in IndexedDB (thumbnail shows, upload sends 0 bytes). Store the bytes instead.
// A Blob that can't be read any more is stored as-is, so nothing is ever dropped from the draft.
const bufOf = new WeakMap();
async function toStore(b) {
  if (!b || !(b instanceof Blob)) return b;
  if (bufOf.has(b)) return bufOf.get(b);
  try { const buf = await b.arrayBuffer(); if (!buf.byteLength) return b; const v = { buf, type: b.type || "image/jpeg" }; bufOf.set(b, v); return v; } catch { return b; }
}
const fromStore = (v) => (v && v.buf instanceof ArrayBuffer ? new Blob([v.buf], { type: v.type || "image/jpeg" }) : v);
function saveDraft() {
  if (!draftReady) return;
  clearTimeout(draftT);
  draftT = setTimeout(async () => {
    const S = (b) => toStore(b);
    const d = { mode: snap.mode, cat: snap.cat, src: snap.src, how: snap.how,
      shots: Object.fromEntries(await Promise.all(Object.entries(snap.shots).map(async ([k, v]) => [k, await S(v.blob)]))),
      orders: await Promise.all(snap.orders.map((o) => S(o.blob))), extras: await Promise.all(snap.extras.map((x) => S(x.blob))),
      fields: Object.fromEntries(FIELDS.map((f) => [f, $("#" + f)?.value ?? ""])), at: Date.now() };
    const empty = !Object.keys(d.shots).length && !d.orders.length && !d.extras.length && !d.fields.hint && !d.fields.cost && !d.fields.pLoc && !d.fields.pCond && !d.fields.pOrd;
    idbDo("readwrite", (s) => (empty ? s.delete("snap") : s.put(d, "snap"))).catch(() => {});
  }, 500);
}
function clearDraft() { idbDo("readwrite", (s) => s.delete("snap")).catch(() => {}); $("#draftNote")?.remove(); }
async function restoreDraft() {
  try {
    const d = await idbDo("readonly", (s) => s.get("snap"));
    if (d && Date.now() - (d.at || 0) < 7 * 864e5) {
      const u = (v) => { const b = fromStore(v); return { blob: b, url: URL.createObjectURL(b) }; };
      Object.assign(snap, { mode: d.mode || "package", cat: d.cat || "", src: d.src || "", how: d.how || "order",
        shots: Object.fromEntries(Object.entries(d.shots || {}).map(([k, b]) => [k, u(b)])), orders: (d.orders || []).map(u), extras: (d.extras || []).map(u) });
      for (const [f, v] of Object.entries(d.fields || {})) if ($("#" + f)) $("#" + f).value = v;
      if (Object.values(d.fields || {}).some((v, i) => v && FIELDS[i] !== "hint" && FIELDS[i] !== "cost" && !(FIELDS[i] === "pQty" && v === "1"))) $("#pMore").open = true;
      $("#send").insertAdjacentHTML("beforebegin", `<div class="draftnote" id="draftNote">Draft restored · <button id="draftClear">Clear</button></div>`);
      $("#draftClear").onclick = () => { snap.shots = {}; snap.orders = []; snap.extras = []; FIELDS.forEach((f) => ($("#" + f).value = f === "pQty" ? "1" : "")); clearDraft(); drawSnap(); };
    }
  } catch { /* private mode / no IndexedDB: drafts just don't persist */ }
  draftReady = true;
}
FIELDS.forEach((f) => document.getElementById(f)?.addEventListener("input", saveDraft));
// Swipe-card edits (title, grade, paid, qty, where) per snap + item, so a refresh keeps what was typed.
const editKey = (sid) => "vi_edit_" + sid;
function saveEdits(sid, root) {
  const v = $$(".it[data-i]", root).map((el) => Object.fromEntries(["etitle", "egrade", "ecost", "eqty", "eloc"].map((c) => [c, $("." + c, el)?.value ?? ""]).concat([["open", $("details.edit", el)?.open || false]])));
  localStorage.setItem(editKey(sid), JSON.stringify(v));
}
function restoreEdits(sid, root) {
  let v; try { v = JSON.parse(localStorage.getItem(editKey(sid)) || "null"); } catch { v = null; }
  if (!v) return;
  $$(".it[data-i]", root).forEach((el, k) => { const e = v[k]; if (!e) return; for (const c of ["etitle", "egrade", "ecost", "eqty", "eloc"]) if ($("." + c, el) && e[c] != null) $("." + c, el).value = e[c]; if (e.open) $("details.edit", el).open = true; });
}

async function boot() {
  be ??= await makeBackend(cfg);
  if (be.demo && !$(".demo-flag")) { document.body.insertAdjacentHTML("beforeend", `<button class="demo-flag" id="demoOut">SAMPLE DATA · Sign in</button>`); $("#demoOut").onclick = () => { location.search = ""; }; }
  be.onAuth?.(boot);
  let session = await be.session();
  if (!session && be.demo) { await be.signInEmail("guest@demo"); session = await be.session(); }   // sample mode needs no account
  if (!session) return gateSignIn();
  await be.acceptInvites?.().catch(() => 0);
  stores = await be.stores();
  if (!stores.length && be.demo) { await be.createStore("Sample shop", "reseller"); stores = await be.stores(); }
  if (!stores.length) return gateCreateStore();
  if (!stores.some((s) => s.id === storeId)) storeId = stores[0].id;
  localStorage.setItem("vi_store", storeId);
  $("#storePill").classList.toggle("hide", stores.length < 2);
  $("#store").innerHTML = stores.map((s) => `<option value="${s.id}" ${s.id === storeId ? "selected" : ""}>${esc(s.name)}</option>`).join("");
  $("#gate").classList.add("hide"); $("#app").classList.remove("hide");
  paintIcons(); await restoreDraft(); drawSnap(); refresh(); warnPrices();
  const last = /snap\.html$/.test(location.pathname) ? null : localStorage.getItem("vi_tab"); if (last && last !== "snap" && $(`#tabs button[data-t="${last}"]`)) show(last);
}
function gateSignIn() {
  $("#app").classList.add("hide"); const g = $("#gate"); g.classList.remove("hide");
  g.innerHTML = `<div class="hero-logo">${ic("vault")}</div>
    <h1>Inventory that checks itself in.</h1>
    <p>Snap the package. Vault Reader reads it, verifies the cert, pulls pop and comps, and matches the order you already paid for.</p>
    ${window.VI_CONFIG?.APPLE ? `<button class="btn apple" id="gApple">${ic("apple")}Sign in with Apple</button>
    <div class="or">or</div>` : ""}
    <div class="field"><input class="in" id="gEmail" type="email" autocomplete="email" placeholder="you@email.com"></div>
    <button class="btn sec" id="gGo">${ic("mail")}Email me a sign-in code</button>
    <div id="gCodeBox" class="hide"><div class="field"><input class="in" id="gCode" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="6-digit code" style="text-align:center;letter-spacing:6px;font-size:22px"></div>
    <button class="btn" id="gVerify">Sign in</button></div>
    <button class="btn ghost" id="gDemo">Look around first, no account</button>
    ${be.signInPassword ? `<button class="linkish" id="gPwShow">Sign in with a password</button>
    <div id="gPwBox" class="hide"><div class="field"><input class="in" id="gPw" type="password" autocomplete="current-password" placeholder="Password"></div><button class="btn sec" id="gPwGo">Sign in</button></div>` : ""}
    <div class="note" style="font-size:12px">By signing in you agree to the <a href="terms.html" target="_blank" style="color:var(--gold)">Terms</a> and <a href="privacy.html" target="_blank" style="color:var(--gold)">Privacy policy</a>.</div>
    <div class="note" id="gMsg">${be.demo ? "Demo mode: any email works, nothing leaves this phone." : ""}</div>
    <div class="feat">${ic("spark")}<div><b>Any collectible</b>Cards, slabs, comics, coins, games, toys, vintage tees, sneakers.</div></div>
    <div class="feat">${ic("shield")}<div><b>Cert + pop</b>PSA certs verified with population and pop-higher.</div></div>
    <div class="feat">${ic("live")}<div><b>Built for live sellers</b>Order-matched intake, show run sheets, profit per item.</div></div>`;
  if ($("#gApple")) $("#gApple").onclick = async () => { try { await be.signInApple(); } catch (e) { $("#gMsg").textContent = e.message; } };
  $("#gDemo").onclick = () => { location.search = "?demo"; };
  if ($("#gPwShow")) {
    $("#gPwShow").onclick = () => { $("#gPwBox").classList.toggle("hide"); $("#gEmail").value ? $("#gPw").focus() : $("#gEmail").focus(); };
    const pw = async () => { const email = $("#gEmail").value.trim(); if (!email || !$("#gPw").value) return $("#gMsg").textContent = "Enter your email and password.";
      $("#gPwGo").disabled = true; try { await be.signInPassword(email, $("#gPw").value); } catch (e) { $("#gMsg").textContent = e.message; } finally { if ($("#gPwGo")) $("#gPwGo").disabled = false; } };
    $("#gPwGo").onclick = pw; $("#gPw").onkeydown = (e) => { if (e.key === "Enter") pw(); };
  }
  $("#gGo").onclick = async () => {
    const email = $("#gEmail").value.trim(); if (!email) return $("#gMsg").textContent = "Enter your email.";
    try {
      await be.signInEmail(email);
      if (be.demo) { $("#gMsg").textContent = "Signing you in…"; return; }
      $("#gMsg").textContent = "We emailed you a code. Type it here (or tap the link in the email).";
      $("#gCodeBox").classList.remove("hide"); $("#gGo").textContent = "Send a new code"; $("#gCode").focus();
    } catch (e) { $("#gMsg").textContent = e.message; }
  };
  const verify = async () => {
    const email = $("#gEmail").value.trim(), code = $("#gCode").value.replace(/\D/g, "");
    if (code.length < 6) return $("#gMsg").textContent = "Enter the code from the email.";
    $("#gVerify").disabled = true;
    try { await be.verifyCode(email, code); } catch (e) { $("#gMsg").textContent = e.message; } finally { $("#gVerify").disabled = false; }
  };
  $("#gVerify").onclick = verify;
  $("#gCode").oninput = () => { if ($("#gCode").value.replace(/\D/g, "").length === 6) verify(); };
}
function gateCreateStore() {
  $("#app").classList.add("hide"); const g = $("#gate"); g.classList.remove("hide");
  g.innerHTML = `<div class="hero-logo">${ic("store")}</div><h1>How will you use Vault?</h1><p>You can switch anytime in settings.</p>
    <div class="seg side-seg" id="gSide"><button data-m="collector">🗂️ Collector<br><small>track my collection</small></button><button data-m="reseller" class="on">💰 Seller<br><small>buy, sell, stream</small></button></div>
    <div class="field" style="margin-top:12px"><input class="in" id="gName" maxlength="120" placeholder="Name (e.g. Vault Decks)"></div>
    <button class="btn" id="gMk">Get started</button><div class="note" id="gMsg"></div>`;
  $$("#gSide button").forEach((b) => (b.onclick = () => { $$("#gSide button").forEach((x) => x.classList.toggle("on", x === b)); $("#gName").placeholder = b.dataset.m === "collector" ? "Name (e.g. My Collection)" : "Store name (e.g. Vault Decks)"; }));
  $("#gMk").onclick = async () => {
    const n = $("#gName").value.trim(); if (!n) return;
    const mode = $("#gSide .on")?.dataset.m || "reseller";
    try { const s = await be.createStore(n, mode); storeId = s.id; localStorage.setItem("vi_store", storeId); boot(); } catch (e) { $("#gMsg").textContent = e.message; }
  };
}
$("#store").onchange = () => { storeId = $("#store").value; localStorage.setItem("vi_store", storeId); refresh(); };

// ====================================================================== tabs + refresh
// ---- Collector / Seller sides: same app, the seller-only parts (shows, wheels, SKUs, profit) hide for collectors
const isCollector = () => (stores.find((s) => s.id === storeId)?.mode === "collector");
// Plan ladder: each tier unlocks more, so a collector never sees seller clutter.
// 0 free · 1 Collector · 2 Collector Plus · 3 Collector Max · 4 Seller · 5 Streamer · 6 Shop · 7 Enterprise.
// Free beta: "trial" (and the owner's own PC app, which has no plan) gets everything.
const PLAN_LEVEL = { canceled: 0, free: 0, collector: 1, collector_plus: 2, collector_max: 3, seller: 4, starter: 4, streamer: 5, pro: 5, shop: 6, enterprise: 7, trial: 7, owner: 7 };
const planLevel = () => { const p = stores.find((s) => s.id === storeId)?.plan; return p == null ? 7 : PLAN_LEVEL[p] ?? 0; };
const FEATURE_LEVEL = { lookout: 0, explore: 0, slab: 0, gradeHunt: 2, priceAlerts: 2, market: 1, sellerTools: 4, orders: 4, wheel: 5, shows: 5, stream: 5, team: 6 };
const can = (f) => planLevel() >= (FEATURE_LEVEL[f] ?? 0);
function applySide() {
  const c = isCollector();
  document.body.classList.toggle("collector", c);
  const lv = planLevel(); for (let k = 1; k <= 7; k++) document.body.classList.toggle("lock-" + k, lv < k);
  $$("#sideSw button").forEach((b) => { const on = (b.dataset.m === "collector") === c; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  $("#moreTitle").textContent = c ? "Me" : "Settings";
  $("#moreTab").textContent = c ? "Me" : "Settings";
  if ((c || !can("shows")) && tab === "shows") show("inv");
  if (!c && tab === "shop") { localStorage.setItem("vi_xmode", "shop"); show("explore"); }
  if (location.hash === "#keys" && tab !== "more") show("more");
}
let tab = "snap";
// Collector / Seller switch, always at the top.
$$("#sideSw button").forEach((b) => (b.onclick = async () => {
  if ((b.dataset.m === "collector") === isCollector()) return;
  try { await be.updateStore(storeId, { mode: b.dataset.m }); stores = await be.stores(); } catch (e) { return toast(e.message); }
  if (!$("#wheelBox").hidden) { $("#invMain").hidden = false; $("#wheelBox").hidden = true; }
  Object.assign(inv, { view: "hub", status: "in_hand", cat: "all", plan: "all" }); applySide(); drawTab();
}));
// Inventory opens on its menu; the menu's tiles open one thing at a time.
$$("#tabs button").forEach((b) => (b.onclick = () => { if (b.dataset.t === "inv") { inv.view = "hub"; $("#invMain").hidden = false; $("#wheelBox").hidden = true; } show(b.dataset.t); }));
function show(t) {
  tab = t; localStorage.setItem("vi_tab", t);
  $$("#tabs button").forEach((x) => x.classList.toggle("on", x.dataset.t === (t === "swipe" ? "inv" : t)));
  $$(".screen").forEach((x) => x.classList.toggle("on", x.id === "s-" + t));
  window.scrollTo({ top: 0 });
  drawTab();
}
function valueRules() { const st = stores.find((s) => s.id === storeId) || {}; return { ...W.VALUE_DEFAULTS, ...(st.settings?.value_rules || {}) }; }
// Double-check banner: a price that failed the second check, or one you set and locked.
function priceCheckBox(i) {
  if (!be.confirmPrice || i.status === "sold") return "";
  if (i.price_locked) return `<div class="pcheck ok">🔒 Price set by you · automatic updates won't change it <button class="chip" data-pc-unlock="${i.id}">Unlock</button></div>`;
  // A slab with no grade can only get the raw-card price: ask for the grade right here.
  if (i.type === "slab" && !i.grade && be.refreshPrices && be.updateItem) return `<div class="pcheck"><b>🔢 No grade saved</b>
    <div class="note" style="text-align:left">Until its grade is saved this slab can only be priced as a raw card.</div>
    <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;align-items:center"><select class="in" data-gr-co="${i.id}" style="width:auto;padding:6px 8px">${["PSA", "BGS", "CGC", "SGC", "TAG", "ACE"].map((g) => `<option${(i.grader || "").toUpperCase() === g ? " selected" : ""}>${g}</option>`).join("")}</select>
    <input class="in" data-gr-val="${i.id}" placeholder="Grade, e.g. 9" inputmode="decimal" style="width:110px;padding:6px 8px"><button class="chip on" data-pc-setgrade="${i.id}">Save + price</button></div></div>`;
  const pc = i.price_check; if (!pc || pc.ok) return "";
  return `<div class="pcheck"><b>⚠ Double-check this price</b><ul>${pc.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
    ${i.comps?.product ? `<div class="note" style="text-align:left">Matched: ${esc(i.comps.product)}${i.comps.grade_label ? " · " + esc(i.comps.grade_label) : ""}</div>` : ""}
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button class="chip on" data-pc-ok="${i.id}">Looks right</button><button class="chip" data-pc-pick="${i.id}">Which one is it?</button><button class="chip" data-pc-fix="${i.id}">Type a price</button></div></div>`;
}
// "Which one is it?": the top matches with their prices; one tap sets and locks the price and teaches the app.
async function pickSheet(id, title) {
  const list = await be.priceCandidates(id).catch((e) => { toast(e.message, 6000); return null; }); if (!list) return;
  openSheet(`<h3>Which one is it?</h3><p style="color:var(--mute);margin:0 0 8px">${esc(title || "")}</p>
    ${list.length ? list.map((c) => `<button class="li pickrow" data-pick="${esc(c.id)}"><span style="flex:1;text-align:left"><b>${esc(c.product)}</b><br><small style="color:var(--mute)">${esc(c.set)}${c.grade_label ? " · " + esc(c.grade_label) : ""}</small></span><span class="r num">${c.price != null ? money(c.price) : "no price"}</span></button>`).join("")
      : "<p>No close matches in the price list.</p>"}
    <button class="btn sec" data-pc-fix="${id}" style="margin-top:10px">None of these: type a price</button>`, (r) => {
    r.querySelectorAll("[data-pick]").forEach((b) => (b.onclick = async () => {
      try { await be.pickMatch(id, b.dataset.pick); toast("Set ✓ The app learns from your pick"); closeSheet(); await refresh(); } catch (er) { toast(er.message, 6000); }
    }));
  });
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-pc-ok],[data-pc-fix],[data-pc-unlock],[data-pc-pick],[data-pc-grade],[data-pc-setgrade]"); if (!b) return;
  if (b.dataset.pcGrade) { closeSheet(); return itemSheet(b.dataset.pcGrade); }
  if (b.dataset.pcPick) { const t = b.closest(".pcheck")?.querySelector("b")?.textContent; closeSheet(); return pickSheet(b.dataset.pcPick, t); }
  try {
    if (b.dataset.pcSetgrade) {
      const id = b.dataset.pcSetgrade, g = document.querySelector(`[data-gr-val="${id}"]`)?.value.trim(), co = document.querySelector(`[data-gr-co="${id}"]`)?.value;
      if (!g) return toast("Type the grade first");
      b.disabled = true; await be.updateItem(id, { grader: co, grade: g });
      const r = await be.refreshPrices(storeId, [id]).catch(() => null);
      toast(r?.priced ? `${co} ${g} saved and priced ✓` : `${co} ${g} saved. No price found yet: try "Which one is it?"`, 5000);
    }
    else if (b.dataset.pcOk) { await be.confirmPrice(b.dataset.pcOk); toast("Confirmed ✓ The app learns from this"); }
    else if (b.dataset.pcFix) { const v = prompt("What is it worth? (USD)"); if (v == null || v === "") return; await be.fixPrice(b.dataset.pcFix, v); toast("Price set and locked ✓"); }
    else { await be.unlockPrice(b.dataset.pcUnlock); toast("Unlocked: automatic prices can update it again"); }
    closeSheet(); await refresh();
  } catch (er) { toast(er.message, 6000); }
});
// One item, one lookup: today's price list first (free), same rules and second check as everywhere else.
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-refresh-price]"); if (!b) return;
  const id = b.dataset.refreshPrice, was = items.find((x) => x.id === id)?.market; b.disabled = true; b.textContent = "Checking…";
  try {
    const r = await be.refreshPrices(storeId, [id]); closeSheet(); await refresh();
    const now = items.find((x) => x.id === id)?.market;
    toast(r?.priced ? (now != null && was != null && Math.abs(now - was) >= 0.01 ? `Price updated: ${money(was)} → ${money(now)}` : "Price checked: no change") : "No price found this time. Try \"Which one is it?\"", 5000);
    itemSheet(id);
  } catch (er) { b.disabled = false; b.textContent = "↻ Refresh price"; toast(er.message, 6000); }
});
function reviewSheet(list) {
  openSheet(`<h3>Prices to double-check</h3><p style="color:var(--mute);margin:0 0 8px">These automatic prices didn't pass the second check. Tap <b>Looks right</b> or <b>Fix price</b>. Every answer teaches the app which matches it can trust.</p>
    ${list.map((x) => `<div class="pcheck"><b>${esc(x.title)}</b>${x.grader ? " · " + esc([x.grader, x.grade].join(" ")) : ""} <span class="num" style="float:right">${money(x.market)}</span>
      <ul>${x.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>${x.product ? `<div class="note" style="text-align:left">Matched: ${esc(x.product)}</div>` : ""}
      <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap">${x.no_grade ? `<button class="chip on" data-pc-grade="${x.id}">Add grade</button>` : `${x.market != null ? `<button class="chip on" data-pc-ok="${x.id}">Looks right</button>` : ""}<button class="chip" data-pc-pick="${x.id}">Which one is it?</button>`}<button class="chip" data-pc-fix="${x.id}">Type a price</button></div></div>`).join("") || "<p>All prices passed ✓</p>"}`);
}
function withWorth(i) {
  // A slab with no grade only ever got the raw-card price (Slab #38: $108 slab "worth" $3). Count it as unpriced until the grade is in.
  if (i.type === "slab" && !i.grade && !i.price_locked && i.market != null && i.status !== "sold") i = { ...i, market: null, market_hidden: i.market };
  // No price found and nothing paid: show no value instead of a made-up floor (grading + shipping).
  if (i.market == null && !(Number(i.cost) > 0)) return { ...i, comp_market: null, worth_lifted: false };
  const w = W.worthOf({ ...i, comp_market: i.market }, valueRules());
  const qty = Math.max(i.qty || 1, 1);
  return { ...i, comp_market: i.market, market: w.worth, worth_why: w.why, worth_lifted: w.lifted,
    // No worth = no upside (the server's figure was worked out from the price we just set aside).
    upside: i.status === "sold" ? i.upside : w.worth == null ? null : +((w.worth - (i.cost || 0)) * qty).toFixed(2) };
}
async function refresh() {
  if (!storeId) return;
  applySide();
  try { [snaps, items, shows] = await Promise.all([be.snaps(storeId), be.items(storeId), be.shows(storeId)]); }
  catch (e) { return toast(e.message); }
  mergedItems = items.filter((i) => i.status === "merged");   // kept for Unmerge
  items = markSets(items.filter((i) => i.status !== "merged").map(withWorth));   // merged copies live on inside the kept row
  urls = await be.photoUrls([...snaps.flatMap((s) => (s.photos || []).map((p) => p.storage_path)), ...items.map(firstPhoto)]);
  const rev = snaps.filter((s) => s.status === "review" && s.mode !== "check");
  $("#bSwipe").textContent = rev.length; $("#bSwipe").dataset.n = rev.length;
  const rb = $("#revBar"); if (rb) { rb.hidden = !rev.length; rb.innerHTML = `<b>${rev.length} new scan${rev.length > 1 ? "s" : ""} to review</b><span>Swipe through →</span>`; rb.onclick = () => show("swipe"); }
  if ($("#swBack")) $("#swBack").onclick = () => { inv.view = "hub"; show("inv"); };
  drawQueue(); drawTab(true);
}
function drawTab(quiet = false) {   // quiet = a data refresh, not the user opening the tab
  if (tab === "swipe" && !$("#rc")) drawDeck();
  if (tab === "inv") ($("#wheelBox").hidden ? drawInv() : drawWheel());
  if (tab === "shows") drawShows();
  if (tab === "explore") drawExplore(quiet);
  if (tab === "more") drawMore();
  if (tab === "shop" && !(quiet && $("#shopTab").childElementCount)) drawShop($("#shopTab"), { openSheet, closeSheet, toast, be, shrink }).catch((e) => toast("Shop didn't load: " + e.message));
}
setInterval(() => { if (!document.hidden && !$("#rc") && !document.activeElement?.closest?.("#wheelBox") && !$("#sheet").classList.contains("on") && !$(".scan")) refresh(); }, 12000);

// ====================================================================== SNAP
function drawSnap() {
  $$("#modeSeg button").forEach((b) => {
    b.classList.toggle("on", b.dataset.mode === snap.mode);
    b.onclick = () => { snap.mode = b.dataset.mode; snap.shots = {}; snap.extras = []; snap.orders = []; drawSnap(); };
  });
  const pkg = snap.mode === "package";
  $("#howWrap").classList.toggle("hide", !pkg); $("#pkgMore").classList.toggle("hide", !pkg);
  if (pkg) {
    $("#howChips").innerHTML = Object.entries(HOW).map(([k, h]) => `<button class="how ${snap.how === k ? "on" : ""}" data-k="${k}">${h.l}</button>`).join("");
    $$("#howChips .how").forEach((b) => (b.onclick = () => { if (snap.how === b.dataset.k) return; snap.how = b.dataset.k; snap.shots = {}; snap.orders = []; drawSnap(); }));
  }
  const freeHow = pkg && (snap.how === "collection" || snap.how === "free");
  $("#cost").closest(".field").classList.toggle("hide", freeHow);
  $("#costLbl").textContent = !pkg ? "Paid $" : snap.how === "receipt" ? "Receipt total $" : snap.how === "order" ? "Total paid $" : "Paid $";
  const lead = { hunt: "Lay raw cards face up. See which ones pay to grade.", check: "See what it's worth. Nothing gets added." }[snap.mode] || "";
  $("#snapLead").textContent = lead; $("#snapLead").hidden = !lead;
  $("#catChips").innerHTML = CATS.map(([k, l, e]) => `<button class="chip ${snap.cat === k ? "on" : ""}" data-k="${k}">${e} ${l}</button>`).join("");
  $$("#catChips .chip").forEach((c) => (c.onclick = () => { snap.cat = c.dataset.k; drawSnap(); }));
  $("#srcChips").innerHTML = SOURCES.map(([k, l]) => `<button class="chip ${snap.src === k ? "on" : ""}" data-k="${k}">${l}</button>`).join("");
  $$("#srcChips .chip").forEach((c) => (c.onclick = () => { snap.src = snap.src === c.dataset.k ? "" : c.dataset.k; drawSnap(); }));
  // What's already filled in, so nothing set stays hidden in the fold.
  const sumUp = () => { $("#pSum").textContent = [snap.cat && CATS.find(([k]) => k === snap.cat)?.[1], snap.src && SOURCES.find(([k]) => k === snap.src)?.[1], !freeHow && $("#cost").value.trim() && "$" + $("#cost").value.trim().replace(/^\$/, ""), $("#hint").value.trim() && "note"].filter(Boolean).join(" · ") || "optional"; };
  sumUp(); $("#pMore").onchange = sumUp;

  const tiles = $("#tiles"), extras = $("#extras");
  if (snap.mode === "scan") {
    const live = canLiveScan();
    tiles.className = "tiles"; tiles.style.gridTemplateColumns = "1fr";
    tiles.innerHTML = `
      <div class="tile" style="aspect-ratio:auto;padding:22px 16px" id="rapidTile">${ic("camera")}<b>Rapid snap</b>
        <small>One photo per item, sends right away</small>
        <input type="file" accept="image/*" ${CAP()} id="rapidIn"></div>
      <button class="tile" style="aspect-ratio:auto;padding:22px 16px;border-style:solid;${live ? "" : "opacity:.5"}" id="liveBtn">${ic("scan")}<b>Live scanner</b>
        <small>${live ? "Stays open: point, tap, next" : "Needs the https link"}</small></button>
      <button class="tile" style="aspect-ratio:auto;padding:22px 16px;border-style:solid;${live && be.certLookup ? "" : "opacity:.5"}" id="slabBtn">${ic("scan")}<b>Slab check</b>
        <small>Scan the barcode: price, pop, stolen-list check</small></button>`;
    extras.innerHTML = "";
    $("#rapidIn").onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      if (!(await ensureConsent())) return;
      const blob = await shrinkFit(f); sendOne([{ kind: "scan", blob }], "scan");
    };
    $("#liveBtn").onclick = async () => {
      if (!live) return toast("Live scanner needs the https link");
      if (!(await ensureConsent())) return;
      try {
        await openScanner({
          onShot: (blob, code) => sendOne([{ kind: "scan", blob }], "scan", code ? `Barcode: ${code}` : ""),
          onClose: (n) => { if (n) toast(`${n} sent to Vault Reader`); refresh(); },
        });
      } catch (e) { toast(e.message); }
    };
    $("#slabBtn").onclick = async () => {
      if (!live) return toast("Slab check needs the https app link");
      if (!be.certLookup) return toast("Slab check is coming to this version soon");
      try { await openSlabCheck(slabTools()); } catch (e) { toast(e.message); }
    };
    $("#send").classList.add("hide");
    return;
  }
  $("#send").classList.remove("hide");
  const defs = snap.mode === "package" ? pkgDefs() : TILES[snap.mode];
  const started = Object.keys(snap.shots).length || snap.orders.length || snap.extras.length;   // keep the first look simple
  tiles.className = "tiles" + (defs.length === 3 ? " three" : ""); tiles.style.gridTemplateColumns = "";
  tiles.innerHTML = defs.map(([k, l, s, icn]) => {
    const has = snap.shots[k];
    const coin = snap.cat === "coins";
    let lbl = k === "contents" && snap.mode === "package" && snap.how === "order" && snap.orders.length ? "Order 1 inside" : l, sub = s;
    if (coin && k === "front") { lbl = "Front (obverse)"; sub = "heads side"; }
    if (coin && k === "back") { lbl = "Back (reverse)"; sub = "optional · tails side"; }
    const backable = snap.mode === "package" && k === "contents";
    return `<div class="tile ${has ? "has" : ""}" data-k="${k}">${has ? `<img src="${has.url}" alt="">` : `${ic(icn)}<b>${lbl}</b><small>${sub}</small>`}
      <input type="file" accept="image/*" ${CAP()} data-k="${k}">${has ? `<button class="x" data-x="${k}">Retake</button>` : ""}
      ${backable && has ? backBtn("contents", snap.shots.contents_back) : ""}</div>`;
  }).join("")
    + (snap.mode === "package" ? snap.orders.map((o, i) => `<div class="tile has"><img src="${o.url}" alt=""><span style="position:absolute;left:8px;bottom:8px;z-index:3;background:#000b;border-radius:8px;padding:3px 7px;font-size:11px;color:#fff;font-weight:800">${HOW[snap.how].unit} ${i + 2}</span><button class="x" data-xo="${i}">Remove</button>${backBtn("o" + i, o.back)}</div>`).join("")
      + (!started ? "" : `<label class="addorder" style="grid-column:1/-1;position:relative;display:block;text-align:center;padding:13px;border-radius:14px;background:var(--card2);border:1px solid var(--line2);color:var(--ink);font-weight:800;font-size:14px">${HOW[snap.how].add}<input type="file" accept="image/*" ${CAP()} id="orderIn" style="position:absolute;inset:0;opacity:0"></label>`) : "");
  extras.innerHTML = !started ? "" : snap.extras.map((x, i) => `<div class="mini"><img src="${x.url}" alt=""><button class="x" data-xe="${i}" style="position:absolute;top:2px;right:2px;background:#000a;border:0;color:#fff;border-radius:6px;font-size:11px;z-index:3">✕</button></div>`).join("")
    + (snap.extras.length < 4 ? `<label class="mini" title="Add a close-up">+<input type="file" accept="image/*" ${CAP()} id="extraIn"></label>` : "")
    + `<div style="align-self:center;font-size:12px;color:var(--dim);padding-left:4px">${snap.extras.length ? "" : snap.cat === "coins" ? "Close-ups: date, mint mark" : "Close-ups"}</div>`;
  $$("#tiles input").forEach((inp) => (inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    const blob = await shrinkFit(f); snap.shots[inp.dataset.k] = { blob, url: URL.createObjectURL(blob) }; drawSnap();
  }));
  $$("#tiles [data-x]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); delete snap.shots[b.dataset.x]; drawSnap(); }));
  $$("#tiles [data-xo]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); snap.orders.splice(+b.dataset.xo, 1); drawSnap(); }));
  $$("#tiles [data-back]").forEach((inp) => (inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return; const blob = await shrinkFit(f); const v = { blob, url: URL.createObjectURL(blob) };
    const k = inp.dataset.back; if (k === "contents") snap.shots.contents_back = v; else snap.orders[+k.slice(1)].back = v; drawSnap();
  }));
  $$("#tiles [data-xb]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); e.stopPropagation();
    const k = b.dataset.xb; if (k === "contents") delete snap.shots.contents_back; else delete snap.orders[+k.slice(1)].back; drawSnap(); }));
  const oi = $("#orderIn");
  if (oi) oi.onchange = async () => { const f = oi.files[0]; if (!f) return; const blob = await shrinkFit(f); snap.orders.push({ blob, url: URL.createObjectURL(blob) }); drawSnap(); };
  $$("#extras [data-xe]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); snap.extras.splice(+b.dataset.xe, 1); drawSnap(); }));
  const ex = $("#extraIn");
  if (ex) ex.onchange = async () => { const f = ex.files[0]; if (!f) return; const blob = await shrinkFit(f); snap.extras.push({ blob, url: URL.createObjectURL(blob) }); drawSnap(); };
  drawCamRow();
  $("#send").disabled = !Object.keys(snap.shots).length && !snap.extras.length && !snap.orders.length;
  saveDraft();
}

$("#send").onclick = async () => {
  if (!(await ensureConsent())) return;
  const photos = [...Object.entries(snap.shots).map(([kind, s]) => ({ kind, blob: s.blob })), ...snap.orders.flatMap((o, i) => { const kind = `contents_${snap.how === "order" ? "order" : "item"}${i + 2}`;
    return [{ kind, blob: o.blob }, ...(o.back ? [{ kind: kind + "_back", blob: o.back.blob }] : [])]; }), ...snap.extras.map((x) => ({ kind: "closeup", blob: x.blob }))];
  $("#send").disabled = true;
  const multi = snap.mode === "package" && snap.how === "order" && snap.orders.length ? `${snap.orders.length + 1} separate orders shipped together in this package: the "contents" photo is order 1, "contents_orderN" photos are order N. Keep each order's items separate and match each to its own order #.` : "";
  const hunt = snap.mode === "hunt";
  const huntHint = hunt ? "GRADE HUNT: raw cards laid out. List EVERY card you can see as its own item (kind raw), with exact name, set and printed card number. Note visible condition problems (whitening, scratches, off-center, creases) in notes." : "";
  const ok = await sendOne(photos, hunt ? "check" : snap.mode, [$("#hint").value.trim(), multi, huntHint].filter(Boolean).join(" | "));
  if (ok && (snap.mode === "check" || snap.mode === "hunt")) toast(snap.mode === "hunt" ? "Hunting… every card's raw vs graded value pops up here" : "Checking… the result pops up here");
  const left = ok && snapInfo.skipped?.length ? new Set(snapInfo.skipped.map((n) => photos[n].blob)) : null;
  if (left) {   // some photos couldn't be read on this phone: everything else went; those stay here to retake
    snap.shots = Object.fromEntries(Object.entries(snap.shots).filter(([, s]) => left.has(s.blob)));
    snap.orders = snap.orders.filter((o) => left.has(o.blob) || (o.back && left.has(o.back.blob)));
    snap.extras = snap.extras.filter((x) => left.has(x.blob));
    drawSnap(); const n = $("#snapNote");
    n.textContent = `Sent ${photos.length - left.size} of ${photos.length} ✓ ${left.size} photo${left.size > 1 ? "s" : ""} couldn't be read on this phone and ${left.size > 1 ? "are" : "is"} still here. Retake ${left.size > 1 ? "them" : "it"} and send again.`;
    n.classList.add("err"); $("#send").disabled = false;
  } else if (ok) { $("#snapNote").classList.remove("err"); clearDraft(); snap.shots = {}; snap.extras = []; snap.orders = []; ["#hint", "#cost", "#pCond", "#pOrd"].forEach((x) => ($(x).value = "")); $("#pQty").value = "1"; drawSnap(); $("#snapNote").textContent = "Sent ✓ Snap the next one."; }
  else $("#send").disabled = false;
};

async function sendOne(photos, mode, hint = "") {
  try {
    const pkg = mode === "package", free = pkg && (snap.how === "collection" || snap.how === "free");
    const meta = pkg ? { how: snap.how, qty: num($("#pQty").value) || 1, location: $("#pLoc").value.trim() || null,
      condition: $("#pCond").value.trim() || null, order_no: $("#pOrd").value.trim() || null } : {};
    const extra = pkg ? [
      snap.how === "receipt" ? "Bought in person; the receipt photo shows prices paid" : "",
      snap.how === "collection" ? "From my old collection, cost $0" : snap.how === "free" ? "Free extra / giveaway, cost $0" : "",
      meta.order_no ? "Order # " + meta.order_no : "", meta.condition ? "Condition: " + meta.condition : "", meta.qty > 1 ? "Qty " + meta.qty : "",
    ].filter(Boolean).join(" | ") : "";
    const id = await be.createSnap(storeId, { mode, hint: [hint, extra, mode === "scan" ? $("#hint").value.trim() : ""].filter(Boolean).join(" | "), category: snap.cat, source: snap.src,
      cost: free ? 0 : num($("#cost").value), photos, meta });
    reading.add(id); refresh();
    be.readSnap(id).then(async () => { if (mode === "check") { await refresh(); const s = snaps.find((x) => x.id === id); if (s) checkSheet(s); } })
      .catch((e) => toast("Read failed: " + e.message)).finally(() => { reading.delete(id); refresh(); });
    return true;
  } catch (e) {
    // Stays on screen until the next send, so a failed send is never mistaken for a sent one. Photos stay in the draft.
    const n = $("#snapNote"); n.textContent = "Not sent: " + e.message + ". Your photos are still here, tap Send again."; n.classList.add("err");
    toast("Not sent: " + e.message, 6000); return false;
  }
}

async function ensureConsent() {
  if (await be.hasConsent()) return true;
  return new Promise((res) => {
    openSheet(`<h3>Photos are read by AI</h3>
      <p style="color:var(--mute);font-size:15px">To identify your items, the photos you snap (including shipping labels, which show names and addresses) are sent to <b style="color:var(--ink)">Vault Reader, powered by Anthropic's Claude</b>, a third-party AI service, through our servers. It returns what it reads: item, grade, cert, label details.</p>
      <button class="btn" id="cYes">I agree, read my photos</button><button class="btn sec small" id="cNo">Not now</button>
      <div class="feat">${ic("shield")}<div><b>Used only to read your items</b>Anthropic doesn't use API data to train its models. Photos are stored privately for your store, and you can delete them anytime.</div></div>
      <div class="feat">${ic("doc")}<div><b>Details</b><a href="privacy.html" target="_blank" style="color:var(--gold)">Privacy policy</a></div></div>`, (r) => {
      $("#cYes", r).onclick = async () => { await be.giveConsent(); closeSheet(); res(true); };
      $("#cNo", r).onclick = () => { closeSheet(); res(false); };
    });
  });
}

// ---------------------------------------------------------------- price check (buyer mode)
const enc = encodeURIComponent;
function buyLinks(it) {
  const q = it.search_query || searchQ(it);
  const name = it.number || it.title || q;
  const L = [
    ["eBay: buy it now (cheapest first)", `https://www.ebay.com/sch/i.html?_nkw=${enc(q)}&LH_BIN=1&_sop=15`],
    ["eBay: what it sold for", `https://www.ebay.com/sch/i.html?_nkw=${enc(q)}&LH_Sold=1&LH_Complete=1`],
  ];
  if (it.category === "tcg") L.push(["TCGplayer", `https://www.tcgplayer.com/search/all/product?q=${enc(it.title || q)}`]);
  if (["tcg", "sports_cards", "video_games", "comics", "funko", "lego", "coins"].includes(it.category)) L.push(["PriceCharting", `https://www.pricecharting.com/search-products?q=${enc([it.title, it.set_name].filter(Boolean).join(" "))}&type=prices`]);
  if (it.category === "coins") L.push(["PCGS CoinFacts", `https://www.pcgs.com/coinfacts/search?q=${enc(it.title || q)}`]);
  if (it.category === "sneakers") L.push(["StockX", `https://stockx.com/search?s=${enc(name)}`], ["GOAT", `https://www.goat.com/search?query=${enc(name)}`]);
  if (["apparel", "sneakers", "toys", "vinyl", "movies", "memorabilia"].includes(it.category)) L.push(["Mercari", `https://www.mercari.com/search/?keyword=${enc(q)}`]);
  if (it.cert && /PSA/i.test(it.grader || "")) L.unshift(["PSA's page: estimate, sales, offers", `https://www.psacard.com/cert/${enc(it.cert)}`]);
  if (it.cert && /CGC/i.test(it.grader || "")) L.push([`CGC cert ${it.cert}`, ["comics", "magazines"].includes(it.category) ? `https://www.cgccomics.com/certlookup/${enc(it.cert)}/` : `https://www.cgccards.com/certlookup/${enc(it.cert)}/`]);
  if (it.cert && /NGC/i.test(it.grader || "")) L.push([`NGC cert ${it.cert}`, `https://www.ngccoin.com/certlookup/${enc(it.cert)}/`]);
  if (it.cert && /PCGS/i.test(it.grader || "")) L.push([`PCGS cert ${it.cert}`, `https://www.pcgs.com/cert/${enc(it.cert)}`]);
  return L;
}
// Price ladder for the stream overlay: raw, PSA 8, PSA 9, PSA 10 (marks the grade it's in now).
function ladderOf(it) {
  const g = it.comps?.grades || []; const f = (p) => g.find(p)?.price ?? null; const now = String(it.grade || "").match(/\d+(\.\d)?/)?.[0];
  return [["Raw", f((x) => x.grade === "raw"), !it.grader], ["PSA 8", f((x) => x.grade === "8" && !x.grader), now === "8"], ["PSA 9", f((x) => x.grade === "9" && !x.grader), now === "9"],
    ["PSA 10", f((x) => x.grader === "PSA" && x.grade === "10"), now === "10"]].filter(([, p]) => p != null).map(([label, price, n]) => ({ label, price, now: !!n }));
}
// What the slab scanner can do here. read = one photo to Vault Reader, as a price check (never lands in inventory).
// Is this card in a wheel, or planned for one? Then it goes on stream without a price.
const inWheel = (c) => { const n = (v) => String(v || "").replace(/\W/g, ""), it = items.find((i) => (c?.item_id || c?.id) === i.id || (c?.cert && n(i.cert) === n(c.cert)));
  return !!it && (W.planOf(it).plan === "wheel" || shows.some((sh) => sh.wheel && sh.status !== "done" && sh.show_items?.some((x) => x.item_id === it.id)) || !!wheel?.picks?.some((p) => W.partsOf(p).some((x) => x.id === it.id))); };
const slabTools = () => ({ lookup: (c, g) => be.certLookup(c, g), push: be.livePush && ((card) => be.livePush(noWheelPrice(card, inWheel(card)), storeId)), read: be.demo ? null : async (blob, code) => {
  if (!(await be.hasConsent())) { $("#scanRoot [data-a=close]")?.click(); await ensureConsent(); throw new Error("Open Slab check again"); }
  const id = await be.createSnap(storeId, { mode: "check", hint: `Slab in front of the camera, cert ${code.cert}`, category: "", source: "", cost: null, photos: [{ kind: "front", blob }], meta: {} });
  await be.readSnap(id); const s = (await be.snaps(storeId)).find((x) => x.id === id), it = s?.read?.items?.[0];
  if (s) be.deleteSnap(s).catch(() => {});
  return it && { ...liveCard(it), stolen: it.stolen?.source ?? null };
} });
const liveCard = (it) => ({ title: it.title, set: it.set_name, number: it.number, variant: it.variant, grader: it.grader, grade: it.grade, cert: it.cert,
  price: it.comps?.market ?? it.market ?? null, pop: it.pop, verified: !!it.cert_check?.ok, ladder: ladderOf(it), img: it.comps?.image });
// Grade upside: raw price vs PSA 9 / PSA 10 for a raw card, minus grading + shipping (your value rules).
function gradeUpside(it) {
  const g = it.comps?.grades || []; if (it.grader || !g.length) return null;
  const find = (pred) => g.find(pred)?.price ?? null;
  const raw = find((x) => x.grade === "raw") ?? it.comps?.market ?? null;
  const p9 = find((x) => x.grade === "9" && !x.grader), p10 = find((x) => x.grader === "PSA" && x.grade === "10");
  if (raw == null || p10 == null) return null;
  const vr = valueRules(); const cost = (vr.fees?.PSA ?? 25) + (vr.ship ?? 6);
  const net10 = +(p10 - raw - cost).toFixed(2), net9 = p9 != null ? +(p9 - raw - cost).toFixed(2) : null;
  const verdict = net10 >= 50 && p10 >= raw * 3 ? "hot" : net10 >= 15 ? "maybe" : "no";
  return { raw, p9, p10, cost, net9, net10, verdict };
}
function upsideBox(u) {
  if (!u) return "";
  const col = { hot: "#34d27f", maybe: "#f0c35a", no: "var(--dim)" }[u.verdict];
  const lab = { hot: "🔥 Grade it if it's clean", maybe: "Maybe: only if it's near perfect", no: "Keep it raw" }[u.verdict];
  return `<div style="border:1px solid ${col}66;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:13px">
    <b style="color:${col}">${lab}</b>
    <div style="display:flex;gap:14px;margin-top:4px;flex-wrap:wrap"><span>Raw <b>${money2(u.raw)}</b></span>${u.p9 != null ? `<span>PSA 9 <b>${money2(u.p9)}</b></span>` : ""}<span>PSA 10 <b style="color:${col}">${money2(u.p10)}</b></span></div>
    <div style="color:var(--dim);font-size:12px;margin-top:3px">After ${money(u.cost)} grading + shipping: PSA 10 nets ${u.net10 >= 0 ? "+" : ""}${money2(u.net10)}${u.net9 != null ? ` · PSA 9 nets ${u.net9 >= 0 ? "+" : ""}${money2(u.net9)}` : ""}. Check centering, corners, edges and surface first.</div></div>`;
}
function checkSheet(s) {
  const hunt = /GRADE HUNT/.test(s.hint || "");
  let its = s.read?.items || [];
  if (hunt) its = its.map((it, i) => ({ ...it, _i: i, _u: gradeUpside(it) })).sort((a, b) => (b._u?.net10 ?? -1e9) - (a._u?.net10 ?? -1e9));
  const hot = hunt ? its.filter((x) => x._u?.verdict === "hot").length : 0;
  openSheet(`<h3>${hunt ? `Grade hunt: ${its.length} card${its.length === 1 ? "" : "s"}` : its.length ? (its.length > 1 ? its.length + " items found" : esc(its[0].title || "Item")) : "Couldn't tell what this is"}</h3>
    ${hunt ? `<div class="note" style="text-align:left">${hot ? `<b style="color:#34d27f">${hot} worth grading if clean</b> · ` : "Nothing jumps out · "}best first. Values from PriceCharting; grading cost from your value rules.</div>` : ""}
    ${its.map((it, i) => {
      const sub = [it.brand, it.year, it.set_name, it.number && (String(it.number).includes("/") ? it.number : "#" + it.number), it.variant, it.size && "Size " + it.size].filter(Boolean).join(" · ");
      const c = it.comps;
      return `<div class="showcard" style="margin-top:10px">
        ${its.length > 1 ? `<b>${esc(it.title || "")}</b>` : ""}
        <div style="color:var(--mute);font-size:13px;margin:2px 0 8px">${esc(sub)}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;font-size:12px">
          ${it.grader ? `<span class="chip on">${esc(it.grader)} ${esc(it.grade || "")}</span>` : ""}
          ${it.condition ? `<span class="chip">${esc(it.condition)}</span>` : ""}
          ${it.stolen ? `<span class="chip" style="background:#b42318;color:#fff;border-color:#b42318">⚠ Cert number found on a stolen list</span>` : ""}
          ${it.seen?.other_vaults ? `<span class="chip" style="background:#b42318;color:#fff;border-color:#b42318">⚠ Cert seen in ${it.seen.other_vaults} other vault${it.seen.other_vaults > 1 ? "s" : ""}${it.seen.mismatch ? ": different card/grade" : ""}</span>` : ""}
          ${it.cert_check?.ok ? `<span class="chip">✓ cert verified</span>` : ""}
          <span class="chip">${it.confidence ?? "?"}% sure</span></div>
        ${ownedBox(it)}
        ${upsideBox(it._u ?? gradeUpside(it))}
        ${c?.market ? `<div style="display:flex;justify-content:space-between;align-items:baseline"><span style="color:var(--mute);font-size:12px;letter-spacing:.08em">MARKET VALUE</span><b style="font-size:26px" class="val">${money(c.market)}</b></div>
          <div style="color:var(--dim);font-size:12px">${esc(c.source || "")}${c.live?.from ? ` · eBay listings from ${money(c.live.from)}` : ""}</div>`
          : `<div style="color:var(--mute);font-size:13px">No price feed connected yet. Tap <b>what it sold for</b> for real sold prices.</div>`}
        ${it.pop?.total ? `<div style="color:var(--mute);font-size:13px;margin-top:6px">Pop ${fmtN(it.pop.total)} at this grade · ${fmtN(it.pop.higher || 0)} higher</div>` : ""}
        ${it.notes ? `<div style="color:var(--dim);font-size:12px;margin-top:6px">${esc(it.notes)}</div>` : ""}
        <div class="sec-t" style="margin-top:12px">Look it up</div>
        <div class="group">${buyLinks(it).map(([l, u]) => `<a class="li" href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}<span class="r">↗</span></a>`).join("")}</div>
        ${be.livePush ? `<button class="btn sec small" data-live="${it._i ?? i}" style="margin-top:10px">📺 Show on stream</button>` : ""}
        ${be.tickerOn && ["pack", "sealed"].includes(it.kind) && it.set_name ? `<button class="btn sec small" data-tick="${esc(it.set_name)}" style="margin-top:10px">🔥 Chase cards on stream</button>` : ""}
        <button class="btn sec small" data-bought="${it._i ?? i}" style="margin-top:10px">${hunt ? "Keep it: add to inventory" : "Bought it: add to inventory"}</button>
      </div>`;
    }).join("")}
    <button class="btn" id="ckDone">Done</button>`, (r) => {
    $("#ckDone", r).onclick = async () => { await be.closeSnap?.(s.id); closeSheet(); refresh(); };
    $$("[data-tick]", r).forEach((b) => (b.onclick = () => openTicker(b.dataset.tick)));
    $$("[data-live]", r).forEach((b) => (b.onclick = async () => { const it = (s.read?.items || [])[+b.dataset.live]; try { const x = await be.livePush(noWheelPrice(liveCard(it), inWheel(it)), storeId); toast(x?.viewers ? "On stream ✓" : "Sent: add the overlay link in OBS to see it"); } catch (e) { toast(e.message); } }));
    $$("[data-bought]", r).forEach((b) => (b.onclick = async () => {
      const paid = prompt("What did you pay? $", ""); if (paid === null) return;
      await be.acceptSnap(s.id, (s.read?.items || []).map((_, j) => (j === +b.dataset.bought ? { index: j, cost: paid } : { index: j, skip: true })));
      closeSheet(); toast("Added to inventory"); refresh();
    }));
  });
}

function drawQueue() {
  const q = snaps.filter((s) => ["pending", "reading", "error"].includes(s.status) || reading.has(s.id)).slice(-12).reverse();
  $("#queueWrap").classList.toggle("hide", !q.length);
  $("#queue").innerHTML = q.map((s) => {
    const p = (s.photos || []).find((x) => x.kind !== "label") || s.photos?.[0];
    const busy = s.status === "reading" || reading.has(s.id);
    return `<div class="qrow">${p && urls[p.storage_path] ? `<img src="${esc(urls[p.storage_path])}" alt="">` : `<div class="ph"></div>`}
      <div class="t"><div>${busy ? "Vault Reader is reading…" : s.status === "error" ? "Couldn't read" : "Waiting"}</div>
      <div>${esc(s.error || [CAT[s.category || ""]?.l, SRC[s.source]].filter(Boolean).join(" · ") || s.mode)} · ${ago(s.created_at)}</div></div>
      ${busy ? `<div class="spin"></div>` : `<div class="acts"><button data-retry="${s.id}">${s.status === "pending" ? "Read" : "Retry"}</button><button data-del="${s.id}">${ic("trash")}</button></div>`}</div>`;
  }).join("");
  $$("#queue [data-retry]").forEach((b) => (b.onclick = () => { reading.add(b.dataset.retry); refresh(); be.readSnap(b.dataset.retry).catch((e) => toast(e.message)).finally(() => { reading.delete(b.dataset.retry); refresh(); }); }));
  $$("#queue [data-del]").forEach((b) => (b.onclick = async () => { if (!confirm("Delete this snap and its photos?")) return; await be.deleteSnap(snaps.find((s) => s.id === b.dataset.del)); refresh(); }));
  $$("#queue svg").forEach((s) => { s.style.width = "15px"; s.style.height = "15px"; });
}

// ====================================================================== SWIPE
function drawDeck() {
  const rev = snaps.filter((s) => s.status === "review" && s.mode !== "check");
  $("#deckCount").textContent = rev.length ? `${rev.length} to review` : "";
  const box = $("#deck"), s = rev[0];
  if (!s) {
    box.innerHTML = `<div class="empty">${ic("cards")}<b>All caught up</b>Snap a package and Vault Reader will line it up here.</div>`;
    return;
  }
  const list = s.read?.items || s.read?.cards || [], matches = shareMatches(s.read?.items || s.read?.cards || [], s.matches || [], items), label = s.read?.label || {};
  const photos = s.photos || [];
  const ordered = [...photos.filter((p) => p.kind !== "label"), ...photos.filter((p) => p.kind === "label")];
  const paper = photos.filter((p) => PAPER.includes(p.kind) && urls[p.storage_path]);
  box.innerHTML = `<div class="stack">${rev.length > 1 ? `<div class="behind"></div>` : ""}<div class="rc" id="rc">
    <span class="stamp y">LOG IT</span><span class="stamp n">NOPE</span>
    ${paper.length ? `<div class="paper">${paper.map((p) => `<button class="pthumb" data-full="${esc(urls[p.storage_path])}"><img src="${esc(urls[p.storage_path])}" alt=""><span>${esc(photoCap(p.kind))}</span></button>`).join("")}</div>` : ""}
    ${label.recipient_name || label.tracking || s.source ? `<div class="label-strip">${ic("truck")}<span>${label.recipient_name ? `To <b>${esc(label.recipient_name)}</b>` : ""}${label.sender ? ` from ${esc(label.sender)}` : ""}${label.tracking ? ` · ${esc(label.carrier || "")} …${esc(String(label.tracking).replace(/\s/g, "").slice(-6))}` : ""}${!label.recipient_name && s.source ? `Bought on <b>${esc(SRC[s.source] || s.source)}</b>` : ""}</span></div>` : ""}
    ${list.length ? list.map((it, i) => itemBlock(it, matches[i] || {}, i, list.length, s)).join("") : `<div class="it"><div class="ttl">Nothing recognized</div><div class="sub">Swipe left and tell Vault Reader what it is.</div></div>`}
  </div></div>
  <div class="yn"><button class="no" id="bNo">${ic("x")}Fix</button><button class="yes" id="bYes">${ic("check")}${list.length > 1 ? `Log all ${list.length}` : "Log it"}</button></div>`;
  const rc = $("#rc");
  $$("[data-full]", rc).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); viewFull(b.dataset.full); }));
  $("#bYes").onclick = () => decide(s, true); $("#bNo").onclick = () => decide(s, false);
  restoreEdits(s.id, rc);
  loadPicks(rc, s, async () => { const y = scrollY, ry = rc.scrollTop; await refresh(); drawDeck(); scrollTo(0, y); const n = $("#rc"); if (n) n.scrollTop = ry; });   // refresh alone never redraws an open review: the pick looked stuck on "Saving…"
  // Point two or more at the same order and its price splits between them.
  $$(".pick", rc).forEach((p) => (p.dataset.was = p.value, p.onchange = () => {
    for (const id of new Set([p.dataset.was, p.value])) {
      const o = id && items.find((x) => x.id === id), els = $$(".pick", rc).filter((x) => x.value === id); if (!o) continue;
      const c = shares(o, els.length); els.forEach((x, k) => { $(".ecost", x.closest(".it")).value = c[k] ?? ""; });
    }
    if (!p.value) $(".ecost", p.closest(".it")).value = "";
    p.dataset.was = p.value; saveEdits(s.id, rc);
  }));
  rc.addEventListener("input", () => saveEdits(s.id, rc)); $$("details.edit", rc).forEach((d) => d.addEventListener("toggle", () => saveEdits(s.id, rc)));
  $$(".addcost", rc).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const el = b.closest(".it"); const d = $("details.edit", el); d.open = true; const f = $(".ecost", el); f.focus(); f.scrollIntoView({ block: "center", behavior: "smooth" }); }));
  let x0 = null, y0 = null, dx = 0, horiz = null;
  rc.addEventListener("touchstart", (e) => { if (e.target.closest("input,button,select,a,summary,.gallery,details")) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; horiz = null; rc.style.transition = "none"; }, { passive: true });
  rc.addEventListener("touchmove", (e) => {
    if (x0 == null) return; dx = e.touches[0].clientX - x0; const dy = e.touches[0].clientY - y0;
    if (horiz == null && Math.abs(dx) + Math.abs(dy) > 8) horiz = Math.abs(dx) > Math.abs(dy);
    if (!horiz) return;
    rc.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`;
    $(".stamp.y", rc).style.opacity = Math.max(0, dx / 110); $(".stamp.n", rc).style.opacity = Math.max(0, -dx / 110);
  }, { passive: true });
  rc.addEventListener("touchend", () => {
    if (x0 == null) return; rc.style.transition = ""; x0 = null;
    // A swipe only asks; the Fix / Log buttons are the instant way. Longer drag so it doesn't fire by accident.
    const back = () => { rc.style.transform = ""; $$(".stamp", rc).forEach((x) => (x.style.opacity = 0)); };
    const far = Math.min(190, rc.clientWidth * 0.45);
    if (horiz && Math.abs(dx) > far) {
      const yes = dx > 0, n = (s.read?.items || []).length;
      openSheet(`<h3>${yes ? (n > 1 ? `Log all ${n} items?` : "Log this item?") : "Send back to fix?"}</h3>
        <button class="btn" id="swY">${yes ? "Yes, log " + (n > 1 ? "all " + n : "it") : "Yes, send back"}</button><button class="btn sec small" id="swN">Cancel</button>`, (r) => {
        $("#swY", r).onclick = () => { sheetOnClose = null; closeSheet(); decide(s, yes); };
        $("#swN", r).onclick = () => { closeSheet(); back(); };
      }, { onClose: back });
    } else back();
    dx = 0;
  });
}

// ---- camera source toggle + desk station (USB microscope / webcam on a computer)
function drawCamRow() {
  const row = $("#camRow"); if (!row) return;
  const lib = localStorage.getItem("vi_camsrc") === "library";
  const desk = !!navigator.mediaDevices?.getUserMedia && matchMedia("(pointer:fine)").matches;
  row.innerHTML = `<div class="seg"><button data-cs="camera" class="${lib ? "" : "on"}">Camera</button><button data-cs="library" class="${lib ? "on" : ""}">Photos & Files</button></div>`
    + (desk || (matchMedia("(pointer:fine)").matches && !isSecureContext) ? `<button class="deskbtn" id="deskBtn">${ic("camera")}Desk camera</button>` : "");
  $$("[data-cs]", row).forEach((b) => (b.onclick = () => { localStorage.setItem("vi_camsrc", b.dataset.cs); drawSnap(); }));
  const db = $("#deskBtn"); if (db) db.onclick = deskCam;
}
// Live camera on a desk computer: pick a USB microscope or webcam, capture full-size frames into the next empty slot.
async function deskCam() {
  if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) return toast(`Browsers only allow cameras on a secure page: on this PC open http://localhost:${location.port || 80}`);
  let stream = null;
  const stop = () => stream?.getTracks().forEach((t) => t.stop());
  const slots = () => (snap.mode === "package" ? pkgDefs() : TILES[snap.mode] || []).map(([k, l]) => [k, l]).filter(([k]) => !snap.shots[k]);
  openSheet(`<h3>Desk camera</h3>
    <select class="in" id="dcDev"></select>
    <video id="dcVid" autoplay playsinline muted style="width:100%;border-radius:12px;background:#000;margin:10px 0;max-height:52vh"></video>
    <select class="in" id="dcTo"></select>
    <button class="btn" id="dcShot">${ic("camera")}Capture</button>
    <div class="note" id="dcMsg">Tip: microscopes look best with the coin flat and lit from the side.</div>`, async () => {
    const start = async (id) => {
      stop();
      stream = await navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id }, width: { ideal: 3840 }, height: { ideal: 2160 } } : { width: { ideal: 3840 }, height: { ideal: 2160 } } });
      $("#dcVid").srcObject = stream;
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
      const cur = stream.getVideoTracks()[0]?.getSettings().deviceId;
      $("#dcDev").innerHTML = devs.map((d, i) => `<option value="${esc(d.deviceId)}" ${d.deviceId === cur ? "selected" : ""}>${esc(d.label || "Camera " + (i + 1))}</option>`).join("");
      localStorage.setItem("vi_deskcam", cur || "");
    };
    const fillTo = () => { $("#dcTo").innerHTML = slots().map(([k, l]) => `<option value="${k}">Into: ${esc(l)}</option>`).join("") + `<option value="__closeup">Into: Close-up</option>`; };
    fillTo();
    try { await start(localStorage.getItem("vi_deskcam") || null); } catch { try { await start(null); } catch (e) { $("#dcMsg").textContent = "Couldn't open a camera: " + e.message; } }
    $("#dcDev").onchange = () => start($("#dcDev").value).catch((e) => ($("#dcMsg").textContent = e.message));
    $("#dcShot").onclick = async () => {
      const v = $("#dcVid"); if (!v.videoWidth) return;
      const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
      const raw = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92)); const blob = await shrinkFit(raw);
      const to = $("#dcTo").value, item = { blob, url: URL.createObjectURL(blob) };
      if (to === "__closeup" || !to) { if (snap.extras.length >= 4) return toast("4 close-ups max"); snap.extras.push(item); } else snap.shots[to] = item;
      drawSnap(); fillTo(); $("#dcMsg").textContent = `Captured ${v.videoWidth}×${v.videoHeight}`;
    };
  }, { onClose: stop });
}
// Photos: label / slip / receipt are paperwork; everything else shows items.
const PAPER = ["label", "slip", "receipt"];
// The photo an item is in: the one the reader named, else the Nth inside photo when counts line up, else the first (shared).
function itemPhoto(it, i, s) {
  const inside = (s.photos || []).filter((p) => !PAPER.includes(p.kind));
  if (!inside.length) return null;
  const named = inside.find((p) => p.kind === it.photo);
  if (named) return { p: named, shared: false };
  const n = (s.read?.items || []).length;
  if (inside.length === n) return { p: inside[i], shared: false };
  return { p: inside[Math.min(i, inside.length - 1)], shared: inside.length < n };
}
function viewFull(src) {
  const v = document.createElement("div"); v.className = "fullv"; v.innerHTML = `<img src="${esc(src)}" alt="">`;
  v.onclick = () => v.remove(); document.body.appendChild(v);
}
// Cost · Market · Retail in one small line. Blank cost shows "add cost", which opens the editor on that field.
function retailTxt(v) { return v == null || v === "" ? "—" : Number(v) === 0 ? "free promo" : money2(Number(v)); }
const CURSYM = { JPY: "¥", EUR: "€", GBP: "£", CAD: "C$", AUD: "A$", CNY: "¥", KRW: "₩" };
const origTxt = (cur, v) => (cur && v != null ? ` <small class="orig">(${CURSYM[cur] || cur + " "}${Number(v).toLocaleString()})</small>` : "");
function priceLine(cost, mkt, msrp, i, orig) {
  const c = cost == null || cost === "" ? (orig?.error ? `<b class="warn">check currency</b> ` : "") + `<button class="addcost" data-ac="${i}">add cost</button>` : `<b class="num cst">${money2(cost)}</b>${orig ? origTxt(orig.from, orig.v) : ""}`;
  return `<div class="prices"><span>Cost ${c}</span><span>Market <b class="num ${valC(mkt, cost)}">${money(mkt)}</b>${lossTag(mkt, cost)}</span><span>Retail <b class="num">${retailTxt(msrp)}</b></span></div>`;
}
// "You already have this": finds copies of a scanned item already in this store's inventory (in hand or on the way),
// so nobody buys the same card twice by accident. Same cert = this exact slab. Otherwise name + card number + set.
const OWN_STOP = new Set(["pokemon", "card", "cards", "tcg", "psa", "bgs", "cgc", "sgc", "tag", "beckett", "graded", "gem", "mint", "the", "of", "and", "holo", "english", "japanese", "promo", "rare", "single", "slab", "raw"]);
const ownTok = (s) => new Set(String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 1 && !OWN_STOP.has(w) && !/^\d{4}$/.test(w)));
const ownNum = (n) => { const x = String(n || "").split("/")[0].replace(/[^a-z0-9]/gi, "").replace(/^0+(?=\w)/, "").toLowerCase(); return x || null; };
const ownSet = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
function ownedCopies(it, skipId) {
  const cert = String(it.cert || "").replace(/\D/g, "");
  const tA = ownTok(it.title || it.card_name), nA = ownNum(it.number || it.card_number), sA = ownSet(it.set_name);
  const out = [];
  for (const x of items) {
    if (x.id === skipId || x.status === "cancelled" || x.status === "sold") continue;
    const xc = String(x.cert || "").replace(/\D/g, "");
    if (cert && xc && cert === xc) { out.push({ x, same: true }); continue; }
    if (!tA.size) continue;
    const tB = ownTok(x.title), nB = ownNum(x.card_number), sB = ownSet(x.set_name);
    if (!tB.size) continue;
    let hit = 0; for (const w of tA) if (tB.has(w)) hit++;
    const overlap = hit / Math.min(tA.size, tB.size);
    const setOk = !sA || !sB || sA === sB || sA.includes(sB) || sB.includes(sA);
    const ok = nA && nB ? nA === nB && setOk && overlap >= 0.5 : !!(sA && sB) && setOk && overlap === 1 && Math.abs(tA.size - tB.size) <= 2;
    if (ok) out.push({ x, same: false });
  }
  return out.sort((a, b) => b.same - a.same);
}
// The slab being scanned is back to back with one you own, or with another in this scan.
function seqNote(it, s) {
  const { owned, scan, tens } = nextTo(it, items, s.read?.items || []);
  if (!owned.length && !scan.length) return "";
  const who = [...owned.map((x) => `${x.sku ? x.sku + " " : ""}${x.title || ""}`), ...scan.map((x) => `${x.title || "another slab"} (this scan)`)];
  return `<div class="seqbox"><b>Sequential${tens ? " 10s" : ""} · ${setWord(who.length + 1)}</b><div>Back to back with ${esc(who.slice(0, 4).join(", "))}${who.length > 4 ? ` and ${who.length - 4} more` : ""}. ${s.mode === "check" ? (tens ? "Back-to-back 10s are rare." : "") : "Keep them together."}</div></div>`;
}
function ownedBox(it, skipId) {
  const cp = ownedCopies(it, skipId);
  if (!cp.length) return "";
  const same = cp.find((c) => c.same);
  const qty = cp.reduce((n, c) => n + Math.max(1, c.x.qty || 1), 0);
  const row = ({ x, same }) => {
    const g = x.grader || x.grade ? [x.grader, x.grade].filter(Boolean).join(" ") : x.type === "sealed" || x.category === "sealed" ? "sealed" : "raw";
    const bits = [`<b>${esc(g)}</b>`, x.cost != null ? `paid <b class="cst">${money2(x.cost)}</b>` : "no cost logged", x.market != null ? `worth <b class="${valC(x.market, x.cost)}">${money(x.market)}</b>` : "",
      x.status === "in_transit" ? "on the way" : x.location ? esc(x.location) : "", x.sku ? esc(x.sku) : ""].filter(Boolean).join(" · ");
    return `<div class="ownr">${same ? "⚠ This exact slab · " : ""}${bits}</div>`;
  };
  return `<div class="owned${same ? " same" : ""}">${ic("cards")}<div><b>${same ? "Already in your vault: same cert" : `You already have ${qty === 1 ? "this" : qty + " of these"}`}</b>
    ${cp.slice(0, 4).map(row).join("")}${cp.length > 4 ? `<div class="ownr">+${cp.length - 4} more</div>` : ""}</div></div>`;
}
// ---- "Which card is it?" (Pokémon singles). Like Collectr / TCGplayer: the number at the bottom (060/159) + name pins the
// exact printing. Nothing is auto-picked: the person taps the right card (with its picture) before it can be logged.
// Same game detection as supabase/functions/_shared/cards.ts gameOf(): Pokémon (any language), One Piece, Magic, Yu-Gi-Oh, Lorcana.
function cardGame(it) {
  if (it.category !== "tcg" || ["sealed", "pack", "lot", "binder"].includes(it.kind)) return null;
  const all = `${it.brand || ""} ${it.title || ""} ${it.set_name || ""} ${it.number || ""}`;
  if (/one piece|\b(OP|ST|EB|PRB)\d{2}-\d{3}\b/i.test(all)) return "onepiece";
  if (/yu-?gi-?oh|konami|\b[A-Z0-9]{3,4}-(EN|JP)?\d{3}\b/i.test(all)) return "yugioh";
  if (/\bmagic\b|\bmtg\b|wizards of the coast/i.test(all)) return "magic";
  if (/lorcana|ravensburger/i.test(all)) return "lorcana";
  if (/digimon|dragon ball|flesh and blood|weiss|metazoo|star wars unlimited|union arena/i.test(all)) return null;
  return /pok[eé]mon/i.test(all) || !it.brand ? "pokemon" : null;
}
const isPokeCard = (it) => !!cardGame(it);
const NUM_HINT = { pokemon: "Card # at the bottom, e.g. 060/159", onepiece: "Card code, e.g. OP01-120", magic: "Collector #, e.g. 123", yugioh: "Set code, e.g. LOB-EN001", lorcana: "Card #, e.g. 12/204" };
// Your photo right next to the card we matched, so checking it is one look.
const cmpPics = (mine, img) => `<div class="cmp"><figure>${mine ? `<button data-full="${esc(mine)}"><img src="${esc(mine)}" alt=""></button>` : `<div class="noimg">No photo</div>`}<figcaption>Yours</figcaption></figure>
  <figure>${img ? `<button data-full="${esc(img)}"><img src="${esc(img)}" alt="" onerror="this.closest('figure').classList.add('gone')"></button>` : `<div class="noimg">No picture yet</div>`}<figcaption>Match</figcaption></figure></div>`;
function pickBox(it, i, mine = "") {
  if (!isPokeCard(it)) return "";
  if (it.cert && it.cert_check?.ok && !it.card_pick) return "";   // graded slab with a verified cert: the grader already says which card it is
  const p = it.card_pick;
  if (p && !p.none) return `<div class="cpick done" data-cp="${i}" data-mine="${esc(mine)}">${cmpPics(mine, p.image_large || p.image)}
    <div class="cpline"><b>✓ ${esc(p.auto && it.comps?.product ? it.comps.product.replace(/ · Pokemon /, " · ") : [it.title, it.set_name, it.number && "#" + it.number].filter(Boolean).join(" · "))}</b><button class="chip cpchange">Wrong card?</button></div></div>`;
  if (p?.none) return `<div class="cpick done" data-cp="${i}"><div><b>Not in the card list</b><div class="sub">Logged as read: ${esc(it.title || "")} ${esc(it.number || "")}</div><button class="chip cpchange">Pick a card</button></div></div>`;
  return `<div class="cpick" data-cp="${i}" data-mine="${esc(mine)}" data-load="1"><div class="sub">Finding the card…</div></div>`;
}
async function loadPicks(root, s, onPicked) {
  for (const box of $$(".cpick", root)) {
    const i = +box.dataset.cp;
    const ch = $(".cpchange", box); if (ch) ch.onclick = (e) => { e.stopPropagation(); box.classList.remove("done"); box.dataset.load = "1"; box.innerHTML = `<div class="sub">Finding the card…</div>`; fill(box, i, null, true); };
    if (box.dataset.load) fill(box, i);
  }
  async function fill(box, i, typed, all) {
    let r; try { r = await be.cardCandidates(s.id, i, typed || null); } catch (e) { box.innerHTML = `<div class="sub">Card list didn't answer: ${esc(e.message)}. <button class="chip cpretry">Try again</button></div>`; $(".cpretry", box).onclick = () => fill(box, i, typed); return; }
    const save = async (card) => { box.innerHTML = `<div class="sub">Saving…</div>`; try { await be.pickCard(s.id, i, card); navigator.vibrate?.(15); await onPicked(); } catch (e) { toast(e.message); fill(box, i, typed); } };
    if (r.cards.length && !all && !typed && !r.needs_number) {   // one best guess, side by side: yes or no
      const c = r.cards[0];
      box.innerHTML = `${cmpPics(box.dataset.mine, c.image_large || c.image)}<div class="cpline"><b>${esc(c.name)}</b><span class="sub">${esc(c.set)} · #${esc(c.number)}</span></div>
        <div class="cpyn"><button class="btn sm" data-yes>Yes, that's it</button><button class="btn sm ghost" data-no>No, show others</button></div>`;
      $("[data-yes]", box).onclick = (e) => { e.stopPropagation(); save(c); }; $("[data-no]", box).onclick = (e) => { e.stopPropagation(); fill(box, i, null, true); };
      $$("[data-full]", box).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); viewFull(b.dataset.full); })); return;
    }
    box.innerHTML = `${box.dataset.mine ? `<img class="cpmine" src="${esc(box.dataset.mine)}" alt="Your photo">` : ""}<h4>Which card is it?</h4>
      ${r.note ? `<div class="cpnote${r.needs_number || (r.cards.length && !r.cards[0].exact) ? " bad" : ""}">${esc(r.note)}</div>` : ""}
      <div class="cpnum"><input class="in cpin" placeholder="${esc(NUM_HINT[r.game] || NUM_HINT.pokemon)}" value="${esc(typed || "")}" inputmode="text"><button class="chip cpfind">Find</button></div>
      ${r.cards.length ? `<div class="cpgrid">${r.cards.map((c, k) => `<button class="cpc${c.exact ? " ex" : ""}" data-k="${k}">${c.image ? `<img loading="lazy" src="${esc(c.image)}" alt="">` : ""}
        <b>${esc(c.name)}</b><span>${esc(c.set)} · #${esc(c.number)}${c.printed_total ? "/" + c.printed_total : ""}</span>${c.price != null ? `<span>${money2(c.price)}</span>` : ""}</button>`).join("")}</div>` : ""}
      <button class="chip cpnone">None of these: log it as read</button>`;
    $(".cpfind", box).onclick = (e) => { e.stopPropagation(); const v = $(".cpin", box).value.trim(); if (v) { box.innerHTML = `<div class="sub">Finding ${esc(v)}…</div>`; fill(box, i, v); } };
    $(".cpin", box).onkeydown = (e) => { if (e.key === "Enter") $(".cpfind", box).click(); };
    $$(".cpc", box).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); save(r.cards[+b.dataset.k]); }));
    $(".cpnone", box).onclick = (e) => { e.stopPropagation(); save(null); };
  }
}
// Lookout: "set this aside" tips (key dates, mint errors, silver, fancy serials, chase printings, oddities the scan saw).
function lookoutBox(it) {
  const h = it.lookout || []; if (!h.length) return "";
  const col = { big: "var(--no)", check: "var(--gold)", info: "var(--mute)" };
  const top = h.some((x) => x.level === "big") ? "🚨 Set this aside" : h.some((x) => x.level === "check") ? "👀 Take a closer look" : "💡 Good to know";
  return `<div class="panel" style="border-color:${h[0].level === "big" ? "var(--no)" : "var(--line)"}"><h4>${top} <span>Lookout</span></h4>
    ${h.map((x) => `<div style="padding:6px 0;border-top:1px solid var(--line)"><b style="color:${col[x.level]}">${esc(x.say)}</b>
      <div class="sub" style="font-size:12.5px">${esc(x.why)} <b>${esc(x.do)}</b></div></div>`).join("")}</div>`;
}
function itemBlock(it, m, i, total, s) {
  const conf = +it.confidence || 0, cc = it.cert_check, best = m.best, cands = m.candidates || [];
  const cat = CAT[it.category] || CAT.other;
  const c = it.comps;
  const attrPaid = Number(String((it.attributes || []).find((a) => /^(price[ _]?paid|paid)$/i.test(a.name))?.value ?? "").replace(/[$,]/g, "")) || null;
  const cost = best?.cost ?? it.paid ?? attrPaid ?? (s.cost == null ? null : total > 1 && s.cost ? Math.round(100 * s.cost / total) / 100 : s.cost);
  const mkt = c?.market ?? c?.live?.median ?? null;
  const pl = mkt != null && cost != null ? mkt - cost : null;
  const sub = [it.brand, it.year, it.set_name, it.number && (String(it.number).includes("/") ? it.number : "#" + it.number), it.variant, it.language && it.language !== "English" ? it.language : null, it.size && "Size " + it.size].filter(Boolean).join(" · ");
  const popTotal = it.pop?.total ? it.pop.total + (it.pop.higher || 0) : 0;
  const popTop = popTotal ? Math.max(1, Math.round(100 * (it.pop.higher || 0) / popTotal)) : 0;   // share graded higher
  const popPct = 100 - popTop;
  const ph = itemPhoto(it, i, s), phUrl = ph && urls[ph.p.storage_path];
  const check = s.status === "review" ? pickBox(it, i, phUrl || "") : "";   // the check shows your photo itself, so it isn't drawn twice
  return `<div class="it" data-i="${i}"><div class="ihead">
    ${phUrl && !check ? `<button class="iph" data-full="${esc(phUrl)}"><img src="${esc(phUrl)}" alt="">${ph.shared ? `<span>shared photo</span>` : ""}</button>` : ""}
    <div class="itx">
    <div class="kicker">${cat.e} ${esc(cat.l)}${total > 1 ? ` · ${i + 1} of ${total}` : ""}</div>
    <div class="ttl">${esc(englishTitle(it) || it.card_name || "Unknown item")}</div>
    <div class="sub">${esc(sub)}</div>
    <div class="tags">
      ${it.grader || it.grade ? `<span class="tag gold">${esc([it.grader, it.grade].filter(Boolean).join(" "))}</span>` : ""}
      ${it.stolen ? `<span class="tag bad" title="${esc(it.stolen.detail)}">⚠ Cert number found on PSA's stolen list. Always double-check the cert number and PSA's list first</span>` : ""}
      ${it.seen?.other_vaults ? `<span class="tag bad" title="${esc(it.seen.detail || "")}">⚠ Cert seen in ${it.seen.other_vaults} other vault${it.seen.other_vaults > 1 ? "s" : ""}${it.seen.mismatch ? " with a different card or grade. Check the label" : ". Check the label"}</span>` : ""}
      ${it.cert ? (() => { const st = !cc ? "" : cc.ok ? "ok" : /^HTTP/.test(cc.detail || "") ? "" : "bad";
        const mark = st === "ok" ? "✓ " : st === "bad" ? "✕ " : "";
        const why = st === "bad" ? ` (not found on ${esc(cc.source)}: check the number, or ask them)` : cc && !st && !cc.ok ? " (not checked yet)" : "";
        return `<span class="tag ${st}">${mark}Cert ${esc(it.cert)}${why}</span>`; })() : ""}
      ${cc && cc.ok ? `<span class="tag ok">${esc(cc.source)} verified</span>` : ""}
      ${it.condition ? `<span class="tag">${esc(it.condition)}</span>` : ""}
      ${it.upc ? `<span class="tag blue">UPC ${esc(it.upc)}</span>` : ""}
      ${(it.attributes || []).slice(0, 3).map((a) => `<span class="tag vio">${esc(a.name)}: ${esc(a.value)}</span>`).join("")}
    </div>
    ${priceLine(cost, mkt, it.msrp, i, it.fx ? { from: it.fx.from, v: it.paid_original, error: it.fx.error } : null)}
    ${it.order_no || it.seller ? `<div class="ordl">${it.order_no ? `Order / lot <b>${esc(it.order_no)}</b>` : ""}${it.seller ? ` · ${esc(it.seller)}` : ""}</div>` : ""}
    </div></div>
    ${check}
    ${cc?.detail ? `<div class="sub" style="margin-top:8px;font-size:12.5px">${/^HTTP/.test(cc.detail) ? `${esc(cc.source)} didn't answer yet. This cert gets checked automatically later.` : `${esc(cc.source)} says: ${esc(cc.detail)}`}</div>` : ""}
    ${lookoutBox(it)}
    ${s.status === "review" || s.mode === "check" ? ownedBox(it, best?.item_id) + seqNote(it, s) : ""}
    ${best ? `<div class="match">${ic("link")}<div><b>Matches your ${esc(SRC[best.platform] || best.platform || "")} order${best.order_no ? " " + esc(best.order_no) : ""}</b><br>${esc(best.sku || "")} · ${esc(best.title || "")} · ${best.shared ? `${money2(best.shared.total)} split across the ${best.shared.n} from this box = <b>${money2(best.cost)} each</b>.${sequential(s.read?.items || []) ? " Certs are in a row, so they get marked as a set." : ""}` : `paid ${money2(best.cost)}. Logging checks it in as In hand, no duplicate.`}</div></div>` : ""}
    ${c ? `<div class="panel"><h4>Market value <span>${esc(c.source)}${c.grade_label ? " · " + esc(c.grade_label) : ""}</span></h4>
        <div class="value"><div class="big num ${valC(mkt, cost)}">${money(mkt)}</div><div class="rng">${c.low != null ? `${money(c.low)} – ${money(c.high)}` : ""}${c.count ? ` · ${c.count} sales${c.window ? " / " + esc(c.window) : ""}` : ""}</div></div>
        ${c.low != null && c.high > c.low ? `<div class="rangebar"><i style="left:${Math.min(100, Math.max(0, 100 * (mkt - c.low) / (c.high - c.low)))}%"></i></div>` : ""}
        ${c.note ? `<div class="kv"><span>Note</span><b style="font-weight:500;text-align:right">${esc(c.note)}</b></div>` : ""}
        ${c.retail ? `<div class="kv"><span>Amazon / stores</span><b style="font-weight:500;text-align:right">${esc(c.retail)}</b></div>` : ""}
        ${c.live ? `<div class="kv"><span>Live on eBay</span><b>${c.live.count} listed · from ${money(c.live.from)}</b></div>` : ""}
        ${cost != null ? `<div class="pl"><span>Paid <b class="cst">${money2(cost)}</b></span><span class="${pl >= 0 ? "up" : "down"}">${pl == null ? "" : (pl >= 0 ? "+" : "") + money(pl) + (cost ? ` (${Math.round(100 * pl / cost)}%)` : "")}</span></div>` : ""}
      </div>` : `<div class="panel"><h4>Market value</h4><div class="sub">No licensed comps for this one yet. ${esc(it.search_query ? "Search: “" + it.search_query + "”" : "")}</div></div>`}
    ${it.pop ? `<div class="panel"><h4>Population <span>${esc(it.pop.source)}</span></h4><div class="pop">
        <div class="ringv" style="--p:${popPct}"><span style="text-align:center;line-height:1.05">${it.pop.higher === 0 ? "TOP<br>POP" : `${popTop}%<br><small style='font-size:8px;color:var(--mute)'>HIGHER</small>`}</span></div>
        <div><div class="n num">${fmtN(it.pop.total)} <span style="font-size:13px;color:var(--mute);font-weight:600">graded ${esc(it.grade || "")}</span></div>
        <div class="s">${fmtN(it.pop.higher)} graded higher${it.pop.with_qualifier ? ` · ${fmtN(it.pop.with_qualifier)} with qualifier` : ""}</div></div></div></div>` : ""}
    ${it.notes ? `<div class="sub" style="margin-top:10px;font-size:13px">📝 ${esc(it.notes)}</div>` : ""}
    <div class="conf">Vault Reader is ${conf || "?"}% sure<div class="bar"><i style="width:${conf}%;background:${conf >= 85 ? "var(--yes)" : conf >= 60 ? "var(--gold)" : "var(--no)"}"></i></div></div>
    <details class="edit"><summary>Edit before logging ›</summary>
      <div class="field"><label>Log as</label><select class="in pick">${cands.map((k) => `<option value="${k.item_id}" ${best?.item_id === k.item_id ? "selected" : ""}>Check in ${esc(k.sku)} · ${esc(k.title || "")} (${k.score}%)</option>`).join("")}<option value="" ${best ? "" : "selected"}>New item (no logged order)</option></select></div>
      <div class="grid2"><div class="field"><label>Title</label><input class="in etitle" value="${esc(englishTitle(it))}"></div><div class="field"><label>Grade</label><input class="in egrade" value="${esc(it.grade || "")}"></div></div>
      <div class="grid3"><div class="field"><label>Paid each $</label><input class="in ecost num" inputmode="decimal" value="${cost ?? ""}"></div><div class="field"><label>Qty</label><input class="in eqty" inputmode="numeric" value="1"></div><div class="field"><label>Where</label><input class="in eloc" placeholder="box / binder"></div></div>
      <label class="skip"><input type="checkbox" class="eskip"> Don't log this one</label>
    </details>
  </div>`;
}

// After logging: everything that shared one order gets its part of the price and a note tying them together.
async function saveShared(shared, reads, picks, ids) {
  const kept = picks.map((p, i) => (p.skip ? -1 : i)).filter((i) => i >= 0), now = await be.items(storeId);
  for (const g of shared) {
    const rows = g.ix.map((i) => now.find((x) => x.id === ids[kept.indexOf(i)]));
    if (rows.some((x) => !x)) throw new Error("Logged item not found");
    const patches = sharedPatches(g, g.ix.map((i) => reads[i]), g.ix.map((i) => picks[i]), rows, !be.local && !be.demo);
    for (const [k, p] of patches.entries()) await be.updateItem(rows[k].id, p);
  }
}
async function decide(s, yes) {
  const rc = $("#rc");
  if (!rc || rc.dataset.busy) return; rc.dataset.busy = "1";   // one tap, one save: a double tap used to log the whole box twice
  try {
    if (yes) {
      const its = s.read?.items || [];
      const need = $$(".it[data-i]", rc).filter((el) => !$(".eskip", el)?.checked && isPokeCard(its[+el.dataset.i] || {}) && !its[+el.dataset.i]?.card_pick);
      // Never block logging: a card you didn't pick is logged as the reader read it (you can pick the exact card later from the item).
      for (const el of need) { try { await be.pickCard(s.id, +el.dataset.i, null); } catch { /* logged as read anyway */ } }
      const picks = $$(".it[data-i]", rc).map((el) => ({
        index: +el.dataset.i,
        match_item_id: $(".pick", el)?.value || null,
        title: (its[+el.dataset.i]?.card_pick && !its[+el.dataset.i].card_pick.none ? englishTitle(its[+el.dataset.i]) : $(".etitle", el)?.value.trim()) || null,
        grade: $(".egrade", el)?.value.trim() || null,
        cost: num($(".ecost", el)?.value),
        qty: num($(".eqty", el)?.value) || 1,
        location: $(".eloc", el)?.value.trim() || null,
        skip: $(".eskip", el)?.checked || false,
      }));
      const { send, shared } = planShared(picks, items);
      const ids = await be.acceptSnap(s.id, send); localStorage.removeItem(editKey(s.id));
      if (shared.length) try { await saveShared(shared, its, picks, ids); } catch (e) { console.error(e); toast("Logged, but the order's cost didn't finish splitting. Open the first one and check what you paid."); await new Promise((ok) => setTimeout(ok, 2500)); }
      navigator.vibrate?.(20);
    } else {
      const note = await askFix();
      if (note === null) { delete rc.dataset.busy; rc.style.transform = ""; $$(".stamp", rc).forEach((x) => (x.style.opacity = 0)); return; }
      await be.rejectSnap(s.id, note); localStorage.removeItem(editKey(s.id));
      reading.add(s.id);
      be.readSnap(s.id).catch((e) => toast(e.message)).finally(() => { reading.delete(s.id); refresh(); });
    }
    rc.style.transform = `translateX(${yes ? 700 : -700}px) rotate(${yes ? 24 : -24}deg)`; rc.style.opacity = 0;
    toast(yes ? "Logged ✓" : "Sent back to Vault Reader with your fix");
    setTimeout(() => { rc.remove(); refresh().then(drawDeck); }, 280);
  } catch (e) { toast(e.message); delete rc.dataset.busy; }
}
function askFix() {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (done) return; done = true; closeSheet(); res(v); };
    openSheet(`<h3>What's off?</h3><p style="color:var(--mute);margin:0 0 6px">Vault Reader will read it again with your note.</p>
      <div class="chips" style="margin:8px -18px 0;padding:0 18px">${["Wrong set", "It's Japanese", "Wrong grade", "1st Edition", "It's a reprint", "Wrong card #", "Not graded", "Wrong size"].map((t) => `<button class="chip" data-t="${t}">${t}</button>`).join("")}</div>
      <div class="field"><input class="in" id="fixIn" placeholder="e.g. it's a PSA 9, not 8"></div>
      <button class="btn" id="fixGo">Read it again</button><button class="btn sec small" id="fixX">Cancel</button>`, (r) => {
      $$(".chip", r).forEach((c) => (c.onclick = () => { $("#fixIn").value = [$("#fixIn").value, c.dataset.t].filter(Boolean).join(", "); }));
      $("#fixGo", r).onclick = () => fin($("#fixIn").value.trim());
      $("#fixX", r).onclick = () => fin(null);
      $("#scrim").onclick = () => { fin(null); $("#scrim").onclick = closeSheet; };
    });
  });
}

// ====================================================================== INVENTORY
// ---------------------------------------------------------------- order tracker (email)
let trk = null, trkAt = 0;
const ST_L = { order: ["Ordered", "#8d95a8"], shipped: ["Shipped", "#5aa9ff"], delayed: ["Delayed", "#ff5a5f"], out_for_delivery: ["Out for delivery", "#f0c35a"], delivered: ["Delivered", "#34d27f"] };
const MER_L = { ebay: "eBay", whatnot: "Whatnot", tcgplayer: "TCGplayer", pokemoncenter: "Pokémon Center", amazon: "Amazon", psa: "PSA", cgc: "CGC", bestbuy: "Best Buy", gamestop: "GameStop", samsclub: "Sam's Club", trollandtoad: "Troll and Toad", japan: "Japan proxy" };
const merName = (s) => MER_L[s.merchant] || (s.merchant ? s.merchant[0].toUpperCase() + s.merchant.slice(1) : (s.carrier || "").toUpperCase() + " package");
async function loadTracker(force) {
  if (!be.tracker) return null;
  if (!force && trk && Date.now() - trkAt < 60000) return trk;
  try { trk = await be.tracker(); trkAt = Date.now(); } catch { trk = null; }
  return trk;
}
async function drawTrackCard() {
  const box = $("#trackCard"); if (!box) return;
  const t = await loadTracker();
  if (!t) { box.innerHTML = ""; return; }
  if (!t.accounts.length) { box.innerHTML = ""; return; }   // connecting email lives in Settings → Order emails
  const line = (c, txt) => `<div class="tl"><span class="dot" style="background:${c}"></span>${txt}</div>`;
  const L = [];
  if (t.today.length) L.push(line("#f0c35a", `<b>${t.today.length}</b> package${t.today.length > 1 ? "s" : ""} arriving today`));
  t.important.filter((s) => !t.today.includes(s)).slice(0, 2).forEach((s) => L.push(line("#ff5a5f", `Important: ${esc(merName(s))}${s.total ? " " + money(s.total) : ""} via ${esc((s.carrier || "").toUpperCase() || "carrier")}${s.signature ? " · signature" : ""}${s.when ? " · " + esc(s.when.slice(5)) : ""}`)));
  if (t.late.length) L.push(line("#ff5a5f", `<b>${t.late.length}</b> past their delivery date`));
  if (t.on_way.length) L.push(line("#5aa9ff", `<b>${t.on_way.length}</b> on the way`));
  if (t.orders30) L.push(line(t.intaken30 < t.orders30 ? "#f0c35a" : "#34d27f", `Last 30 days: <b>${t.orders30}</b> orders, <b>${t.intaken30}</b> through intake`));
  if (t.delivered_not_in.length) L.push(line("#ff5a5f", `<b>${t.delivered_not_in.length}</b> delivered but not intaken yet`));
  if (!L.length) L.push(line("#34d27f", t.last_scan ? "No orders or packages found yet" : "Reading your email…"));
  box.innerHTML = `<div class="track" id="trkGo">${L.join("")}</div>`;
  $("#trkGo").onclick = trackerSheet;
}
async function trackerSheet() {
  const t = await loadTracker(true); if (!t) return;
  const f = { k: "on_way" };
  const tabs = [["on_way", "On the way", t.on_way], ["today", "Today", t.today], ["not_in", "Not intaken", t.delivered_not_in], ["all", "All", t.shipments]];
  const row = (s) => { const [l, c] = ST_L[s.status] || ["", "#8d95a8"];
    return `<div class="shiprow"><div class="m"><b>${esc(merName(s))}</b>${s.total ? " · " + money2(s.total) : ""}${s.seller ? " · " + esc(s.seller) : ""}
      <div>${s.order_nos[0] ? "Order " + esc(s.order_nos[0]) : ""}${s.tracking[0] ? (s.order_nos[0] ? " · " : "") + esc((s.carrier || "").toUpperCase()) + " " + esc(s.tracking[0]) : ""}</div>
      <div>${s.when && s.status !== "delivered" ? "Arrives " + esc(s.when) + " · " : ""}${s.status === "delivered" ? (s.intaken ? "✓ intaken" : s.logged ? "logged, not checked in" : "not in inventory yet") : s.logged ? "✓ logged" : "not logged yet"}</div></div>
      <span class="st" style="background:${c}22;color:${c}">${l}${s.late ? " · late" : ""}</span></div>`; };
  openSheet(`<h3>Orders & packages</h3>
    <div class="chips" id="tkT" style="margin:4px 0 6px">${tabs.map(([k, l, xs]) => `<button class="chip ${k === f.k ? "on" : ""}" data-k="${k}">${l} <span style="opacity:.6">${xs.length}</span></button>`).join("")}</div>
    <div id="tkL"></div>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="btn sec small" id="tkScan">Check email now</button><button class="btn sec small" id="tkMail">Email accounts</button></div>
    <p class="note">${t.last_scan ? "Last checked " + new Date(t.last_scan).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " · checks every 20 min" : ""}</p>`, (r) => {
    const draw = () => { const xs = tabs.find((x) => x[0] === f.k)[2]; $("#tkL", r).innerHTML = xs.length ? xs.map(row).join("") : `<p class="note">Nothing here.</p>`; $$("#tkT .chip", r).forEach((c) => c.classList.toggle("on", c.dataset.k === f.k)); };
    $$("#tkT .chip", r).forEach((c) => (c.onclick = () => { f.k = c.dataset.k; draw(); }));
    $("#tkScan", r).onclick = async (e) => { e.target.textContent = "Checking…"; e.target.disabled = true; try { const x = await be.mailScan(60); toast(`Checked ${fmtN(x.scanned)} emails · ${x.found} new order/shipping${x.errors.length ? " · " + x.errors[0] : ""}`, 6000); } catch (er) { toast(er.message); } closeSheet(); trk = null; drawTrackCard(); trackerSheet(); };
    $("#tkMail", r).onclick = mailSheet;
    draw();
  });
}
async function mailSheet() {
  const t = await loadTracker(true); const provs = await be.mailProviders().catch(() => []);
  openSheet(`<h3>Email accounts</h3>
    <p style="color:var(--mute);margin:0 0 8px">Vault Decks reads order, shipping and delivery emails (eBay, Whatnot, TCGplayer, Pokémon Center, Amazon, PSA, UPS, FedEx, USPS and shops) to track every package and catch anything that never got intaken. Only the order details are saved, never your emails. Your password stays on this PC.</p>
    ${(t?.accounts || []).map((a) => `<div class="shiprow"><div class="m"><b>${esc(a.email)}</b><div>${esc(a.provider)} · ${a.last_error ? "⚠ " + esc(a.last_error) : a.last_scan ? "checked " + new Date(a.last_scan).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "connected"}</div></div><button class="chip" data-rm="${a.id}">Remove</button></div>`).join("")}
    <div class="field"><label>Email</label><input class="in" id="mlE" type="email" autocomplete="off" placeholder="you@icloud.com"></div>
    <div class="note" id="mlHelp" style="text-align:left;margin:-4px 0 8px"></div>
    <div id="mlSteps"></div>
    <div class="field"><label>App password</label><div class="paste-row"><input class="in" id="mlP" type="password" autocomplete="new-password" placeholder="xxxx-xxxx-xxxx-xxxx"><button class="chip" type="button" data-paste="mlP">Paste</button></div></div>
    <div class="field" id="mlHostF" hidden><label>IMAP server</label><input class="in" id="mlH" placeholder="imap.yourprovider.com"></div>
    <button class="btn" id="mlGo">Connect</button>
    <p class="note">An <b>app password</b> is a special code from your email company, not your normal password. It only lets Vault read mail, and you can cancel it any time. Type your email above and the steps for your email company show up.</p>`, (r) => {
    const help = () => { const e = $("#mlE", r).value.trim(); const p = provs.find((x) => new RegExp(x.re, "i").test(e));
      $("#mlHelp", r).textContent = p ? `${p.name}: make an app password at ${p.help}` : e.includes("@") && e.split("@")[1].includes(".") ? "Other provider: enter its IMAP server below." : "";
      $("#mlHostF", r).hidden = !!p || !e.includes("@");
      const g = p && MAIL_STEPS[p.name]; $("#mlSteps", r).innerHTML = g ? guide(...g).replace("<details", "<details open") : ""; };
    wirePaste(r);
    $("#mlE", r).oninput = help;
    $$("[data-rm]", r).forEach((b) => (b.onclick = async () => { if (!confirm("Remove this email account? Its saved password is deleted from the PC.")) return; await be.mailRemove(b.dataset.rm); trk = null; closeSheet(); mailSheet(); drawTrackCard(); }));
    $("#mlGo", r).onclick = async (e) => { const b = e.target; b.disabled = true; b.textContent = "Connecting…";
      try { await be.mailConnect({ email: $("#mlE", r).value, pass: $("#mlP", r).value, host: $("#mlH", r).value }); toast("Connected ✓ Reading the last 45 days of order emails…", 6000); trk = null; closeSheet(); setTimeout(() => { trk = null; drawTrackCard(); }, 15000); drawTrackCard(); }
      catch (er) { toast(er.message, 7000); b.disabled = false; b.textContent = "Connect"; } };
  });
}

function drawInv() {
  drawTrackCard();
  // Items held for someone else (owner set, e.g. a tester's coins) never count in this store's totals.
  const isPC = (i) => i.attributes?.plan === "pc";   // personal collection: kept out of the business numbers
  const inHand = items.filter((i) => !i.owner && (i.status === "in_hand" || i.status === "listed") && (isCollector() || !isPC(i)));
  const sum = (xs, f) => xs.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const month = new Date().toISOString().slice(0, 7);
  const soldMonth = items.filter((i) => !i.owner && i.status === "sold" && String(i.sold_at || "").startsWith(month));
  if (isCollector()) {
    // Up/Down only on items with both a cost and a price: all value minus part of the cost would overstate it.
    const both = inHand.filter((i) => Number(i.cost_total) > 0 && Number(i.market) > 0);
    const val = sum(inHand, (i) => (i.market || 0) * (i.qty || 1)), paid = sum(inHand, (i) => i.cost_total), gain = sum(both, (i) => i.market * (i.qty || 1)) - sum(both, (i) => i.cost_total);
    $("#invStats").innerHTML = `
    <div class="stat"><div class="l">Items</div><div class="v num">${inHand.length}</div></div>
    <div class="stat"><div class="l">Value</div><div class="v num ${gain < 0 ? "under" : "val"}">${money(val)}</div></div>
    <div class="stat"><div class="l">Paid</div><div class="v num cst">${money(paid)}</div></div>
    <div class="stat" title="Counts only items with both what you paid and a price"><div class="l">${gain >= 0 ? "Up" : "Down"}${both.length < inHand.length ? ` <small>on ${both.length}</small>` : ""}</div><div class="v ${gain >= 0 ? "val" : "under"} num">${both.length ? money(gain) : "—"}</div></div>`;
  } else
  $("#invStats").innerHTML = `
    <div class="stat"><div class="l">Items</div><div class="v num">${inHand.length}</div></div>
    <div class="stat"><div class="l">Value</div>${(() => { const w = sum(inHand, (i) => (i.market || 0) * (i.qty || 1)), p = sum(inHand, (i) => i.cost_total); return `<div class="v num ${valC(w, p)}">${money(w)}${lossTag(w, p)}</div>`; })()}</div>
    <div class="stat"><div class="l">Cost</div><div class="v num cst">${money(sum(inHand, (i) => i.cost_total))}</div></div>
    ${(() => { // Profit only on sales with a cost: a sale with no cost entered would count as all profit.
      const costed = soldMonth.filter((i) => Number(i.cost) > 0 || Number(i.cost_total) > 0);
      if (!soldMonth.length) return `<div class="stat" title="Nothing marked sold this month yet. Mark an item sold from its page."><div class="l">Sales · mo</div><div class="v num" style="color:var(--mute)">—</div></div>`;
      if (!costed.length) return `<div class="stat" title="Add what you paid on these sales to see profit"><div class="l">Sold · mo</div><div class="v num">${soldMonth.length}</div></div>`;
      return `<div class="stat" title="This month's sales after fees and shipping, counting only sales with a cost entered"><div class="l">Profit · mo${costed.length < soldMonth.length ? ` <small>on ${costed.length}</small>` : ""}</div><div class="v y num">${money(sum(costed, (i) => i.profit))}</div></div>`; })()}`;
  // Seller: a menu of tiles, then one thing at a time. Collector: the collection itself, with a short row of tools.
  const seller = !isCollector(), hubOn = seller && inv.view !== "list", main = $("#invMain");
  main.classList.toggle("hubview", hubOn); main.classList.toggle("listview", seller && !hubOn);
  $("#invHub").hidden = !hubOn; $("#invTools").hidden = seller; $("#invBrowse").hidden = hubOn;
  $("#invTitle").textContent = !seller ? "My collection" : hubOn ? "Inventory" : inv.plan === "seq" ? "Sequential" : inv.plan === "pc" ? "My collection" : { in_hand: "In hand", in_transit: "On the way", listed: "Listed", sold: "Sold", all: "Everything" }[inv.status] || "Items";
  $("#invBack").onclick = () => { inv.view = "hub"; inv.q = $("#invQ").value = ""; Object.assign(inv, { status: "in_hand", cat: "all", plan: "all" }); $("#invMore").hidden = true; drawInv(); window.scrollTo({ top: 0 }); };
  const tools = seller ? $("#invHub") : $("#invTools"), openList = (status, plan = "all") => { Object.assign(inv, { view: "list", status, plan, cat: "all" }); drawInv(); window.scrollTo({ top: 0 }); };
  const tool = (id, show = true) => {
    const el = $("#" + id) || Object.assign(document.createElement("button"), { id, hidden: true });
    el.className = seller ? "hubt" : "chip"; if (el.parentNode !== tools) tools.append(el);
    el.hidden = !show; return el;
  };
  const face = (el, icn, label, sub) => { el.innerHTML = `<span class="hi">${ic(icn)}</span><b>${label}</b><small class="num">${sub}</small>`; };
  if (seller) {
    const all = tool("allLine"), way = items.filter((i) => !i.owner && i.status === "in_transit"), way$ = tool("wayLine", way.length > 0), wh = tool("wOpen", can("wheel"));
    face(all, "grid", "All items", `${fmtN(inHand.length)} in hand`); all.onclick = () => openList("in_hand");
    face(way$, "truck", "On the way", `${way.length} item${way.length > 1 ? "s" : ""} · ${money(sum(way, (i) => i.cost_total))}`); way$.onclick = () => openList("in_transit");
    face(wh, "vault", "Wheel Builder", "Spots, prizes, profit"); wh.onclick = () => openWheel();
  }
  $("#askLine").onclick = () => openAsk();
  // Free check-up (no AI): duplicates, missing photos/prices/certs/cost on what's in hand.
  const cu = checkup(items.filter((i) => !i.owner && i.status === "in_hand")), cuG = cu.groups.filter((g) => g.items.length);
  const cuLine = tool("cuLine", !!cu.total); seller ? face(cuLine, "check", "Fix up", `${fmtN(cu.total)} thing${cu.total > 1 ? "s" : ""} to check`) : cuLine.innerHTML = `🩺 Fix <span class="num" style="opacity:.6">${cu.total}</span>`;
  cuLine.title = cuG.map((g) => `${g.items.length} ${g.short}`).join(" · "); cuLine.onclick = () => openCheckup(cu);
  const sq = items.filter((i) => i.seq), sqN = new Set(sq.map((i) => i.seq.ids[0])).size, sqLine = tool("sqLine", sqN > 0);
  if (sqN) { seller ? face(sqLine, "link", "Sequential", `${sqN} set${sqN > 1 ? "s" : ""} · ${sq.length} slabs`) : sqLine.innerHTML = `🔗 Sequential <span class="num" style="opacity:.6">${sqN}</span>`; }
  sqLine.classList.toggle("on", !seller && inv.plan === "seq"); sqLine.onclick = () => (!seller && inv.plan === "seq" ? openList("in_hand") : openList("all", "seq"));
  if (be.gradePicks) { const gp = tool("gpLine"); seller ? face(gp, "cards", "Grade picks", "Worth sending in") : gp.innerHTML = "🎓 Grade picks"; gp.onclick = openGradePicks; }
  // Movers (PC only): your PriceCharting-priced items, oldest vs newest daily list. Free; never changes your prices.
  if (be.movers && !isCollector()) {
    const mv = tool("mvLine", !!moversData && !$("#mvLine")?.hidden);
    if (!moversData || Date.now() - moversAt > 3 * 3600e3) { moversAt = Date.now(); be.movers().then((d) => { const first = !moversData; moversData = d; moversIdx = null; drawMovers(mv); if (first && d.up.length + d.down.length) drawInv(); }).catch(() => {}); } else drawMovers(mv);
  }
  if (!isCollector()) {   // the owner's own collection stays out of the business numbers above
    const mine = items.filter((i) => !i.owner && i.status === "in_hand" && isPC(i));
    const pcLine = tool("pcLine", mine.length > 0); pcLine.title = "Kept out of store numbers";
    face(pcLine, "user", "My collection", `${mine.length} · ${money(sum(mine, (i) => (i.market || 0) * (i.qty || 1)))}`); pcLine.onclick = () => openList("in_hand", "pc");
  }
  if (hubOn) return;
  const nf = (inv.cat !== "all") + (inv.plan !== "all"), filt = $("#invFilt");
  if (nf && inv.plan !== "seq") $("#invMore").hidden = false;   // never hide a filter that is on
  filt.classList.toggle("on", !!nf); filt.textContent = nf ? `Filter ${nf}` : "Filter";
  filt.onclick = () => { const m = $("#invMore"); if (nf) { inv.cat = "all"; inv.plan = "all"; m.hidden = true; drawInv(); } else m.hidden = !m.hidden; };
  // Your count first; items you hold for someone else show as "+N" so this matches the totals above.
  const inK = (k) => items.filter((i) => k === "all" || i.status === k);
  const counts = Object.fromEntries(STATUS.map(([k]) => { const all = inK(k), oth = all.filter((i) => i.owner).length; return [k, [all.length - oth, oth]]; }));
  $("#invStatus").innerHTML = STATUS.map(([k, l]) => { const [own, oth] = counts[k];
    return `<button class="chip ${inv.status === k ? "on" : ""}" data-k="${k}">${l} <span style="opacity:.6">${own}</span>${oth ? `<small class="othn" title="${oth} held for someone else, not in your totals">+${oth}</small>` : ""}</button>`; }).join("");
  $$("#invStatus .chip").forEach((c) => (c.onclick = () => { inv.status = c.dataset.k; drawInv(); }));
  const present = [...new Set(items.map((i) => i.category))];
  $("#invCats").innerHTML = [`<button class="chip ${inv.cat === "all" ? "on" : ""}" data-k="all">All types</button>`, ...present.map((k) => `<button class="chip ${inv.cat === k ? "on" : ""}" data-k="${k}">${CAT[k]?.e || ""} ${CAT[k]?.l || k}</button>`)].join("");
  $$("#invCats .chip").forEach((c) => (c.onclick = () => { inv.cat = c.dataset.k; drawInv(); }));
  const ours = items.filter((i) => !i.owner && i.status === "in_hand");
  const pc = Object.fromEntries(W.PLANS.map(([k]) => [k, ours.filter((i) => W.planOf(i).plan === k).length]));
  $("#invPlan").innerHTML = [`<button class="chip ${inv.plan === "all" ? "on" : ""}" data-k="all">All plans</button>`, ...W.PLANS.map(([k, l]) => `<button class="chip ${inv.plan === k ? "on" : ""}" data-k="${k}">${PLAN_E[k]} ${l} <span style="opacity:.6">${pc[k]}</span></button>`)].join("");
  $$("#invPlan .chip").forEach((c) => (c.onclick = () => { inv.plan = c.dataset.k; drawInv(); }));
  const q = inv.q.trim().toLowerCase(), hit = invSearch(items, q);
  const rows = items.filter((i) => (inv.status === "all" || i.status === inv.status) && (inv.cat === "all" || i.category === inv.cat)
    && (inv.plan === "all" || (inv.plan === "seq" ? !!i.seq : !i.owner && W.planOf(i).plan === inv.plan))
    && hit(i));
  const hasCost = (i) => Number(i.cost_total) > 0 && i.market != null;   // gain/loss only means something with both numbers
  const sorted = !SORTS[inv.sort] ? rows : [...rows].filter((i) => !["gain", "loss"].includes(inv.sort) || hasCost(i)).sort(SORTS[inv.sort])
    .concat(["gain", "loss"].includes(inv.sort) ? rows.filter((i) => !hasCost(i)) : []);
  // Sequential view: one block per run, in cert order, back-to-back 10s first
  const seqHtml = (list) => { const g = new Map(); for (const i of list) { const k = i.seq.ids[0]; g.has(k) ? g.get(k).push(i) : g.set(k, [i]); }
    return [...g.values()].sort((a, b) => !!b[0].seq.tens - !!a[0].seq.tens || (b[0].seq.worth || 0) - (a[0].seq.worth || 0)).map((xs) => { const s = xs[0].seq;
      return `<div class="seqh"><b>${esc(xs[0].grader)} ${esc(s.certs[0])}–${esc(s.certs[s.certs.length - 1].slice(-3))}</b><span>${setWord(s.ids.length)}${s.worth ? ` · ${money(s.worth)}` : ""} ${okBtn(xs[0])}</span></div>` + xs.sort((a, b) => Number(a.cert) - Number(b.cert)).map(rowHtml).join(""); }).join(""); };
  const sel = $("#invSort"); if (sel) { sel.value = inv.sort; sel.onchange = () => { inv.sort = sel.value; localStorage.setItem("vi_sort", inv.sort); drawInv(); }; }
  $("#invList").innerHTML = rows.length ? (inv.plan === "seq" ? seqHtml(rows) : sorted.map(rowHtml).join("")) : q ? `<div class="empty">${ic("grid")}<b>Nothing matches "${esc(inv.q.trim())}"</b>Try fewer words, or check the status and plan filters above.</div>` : inv.plan === "pc" ? `<div class="empty">${ic("grid")}<b>Nothing in My collection yet</b>Open an item and set its plan to My collection to keep it out of wheels and sales.<button class="chip wsm" id="invClear" style="margin-top:8px">Show everything</button></div>`
    : inv.plan !== "all" || inv.cat !== "all" || inv.status !== "in_hand" ? `<div class="empty">${ic("grid")}<b>Nothing with these filters</b>${esc([inv.status !== "in_hand" ? inv.status.replace("_", " ") : "", inv.cat !== "all" ? inv.cat.replace(/_/g, " ") : "", inv.plan !== "all" ? `${inv.plan} plan` : ""].filter(Boolean).join(" · "))}<button class="chip wsm" id="invClear" style="margin-top:8px">Show everything</button></div>`
    : `<div class="empty">${ic("grid")}<b>Nothing here yet</b>Swipe-logged items land here.</div>`;
  $("#invClear")?.addEventListener("click", () => { inv.plan = "all"; inv.cat = "all"; inv.status = "in_hand"; drawInv(); });
  $$("#invList .row").forEach((r) => (r.onclick = () => itemSheet(r.dataset.id)));
}
$("#invQ").oninput = (e) => { inv.q = e.target.value; drawInv(); };
const PLAN_E = { pc: "🏠", hold: "🔒", grade: "🔍", sell: "💵", wheel: "🎡" };
// A plan you set shows solid; the app's suggestion shows with a "?" until you confirm or change it.
function planTag(i) { if (isCollector() || i.owner || !["in_hand", "listed"].includes(i.status)) return ""; const p = W.planOf(i); return `<span class="tag ${p.set ? "plan" : "plan sug"}" title="${esc(p.why)}">${PLAN_E[p.plan]} ${W.PLANS.find((x) => x[0] === p.plan)[1]}${p.set ? "" : "?"}</span>`; }
// Approve (or take back) a whole sequential set for wheels. Always the whole set, never one slab of it.
async function approveSet(i, ok) {
  const ids = i.seq?.ids || [];
  for (const id of ids) { const x = items.find((y) => y.id === id); if (!x) continue; const a = { ...(x.attributes || {}) };
    if (ok) { a.seq_ok = true; a.plan = "wheel"; } else { delete a.seq_ok; if (a.plan === "wheel") delete a.plan; }
    await be.updateItem(id, { attributes: a }); }
  if (wheel) wheel.picks = null;
  await refresh(); toast(ok ? `${ids.length} slabs approved for wheels` : "Set is off wheels again");
}
const okBtn = (i) => isCollector() ? "" : `<button class="chip ${W.needsOk(i) ? "" : "on"}" data-seqok="${i.id}">${W.needsOk(i) ? "Approve for wheel" : "✓ Wheel OK"}</button>`;
// Adding to a wheel show by hand: sequential sets that aren't approved stay out.
async function addToShowOk(sh, ids, at) {
  const go = sh.format === "wheel" ? ids.filter((id) => { const x = items.find((y) => y.id === id); return !x || !W.needsOk(x); }) : ids, left = ids.length - go.length;
  if (go.length) await be.addToShow(storeId, sh.id, go, at);
  return `${go.length ? `Added ${go.length}` : "Nothing added"}${left ? `. ${left} sequential left out: approve the set first` : ""}`;
}
function heldIn(id) { const s = shows.find((s) => s.status !== "done" && (s.show_items || []).some((x) => x.item_id === id)); return s ? (s.format === "wheel" ? "Wheel: " : "Show: ") + s.name : null; }
function rowHtml(i) {
  // Rows with a quantity: "x3" badge, cost/market per unit ("ea"), and the big number is the whole row's value (matches the +/-).
  const qty = Math.max(Number(i.qty) || 1, 1), ea = qty > 1 ? " ea" : "";
  const v = i.status === "sold" ? i.sold_price : i.market == null ? i.market : i.market * qty;
  const floorOnly = i.status !== "sold" && i.worth_lifted && i.comp_market == null;   // no price found: the worth is only the floor
  const pl = i.status === "sold" ? i.profit : floorOnly || !(Number(i.cost) > 0) ? null : i.upside;   // no cost entered = upside unknown, not "all profit"
  return `<button class="row" data-id="${i.id}">${picOf(i) ? `<img class="thumb" loading="lazy" decoding="async" src="${esc(picOf(i))}" alt="">` : `<div class="thumb">${CAT[i.category]?.e || "🔹"}</div>`}
    <div class="mid"><div class="a">${esc(i.title || "Untitled")}${qty > 1 ? ` <span class="qtyb">×${qty}</span>` : ""}</div><div class="b">${esc([i.sku, i.set_name || i.brand, i.card_number && "#" + i.card_number, i.size && "Size " + i.size].filter(Boolean).join(" · "))}</div>
      <div class="b pr">${i.worth_lifted ? `<span title="${esc(i.worth_why)}">↑</span> ` : ""}Cost <b class="${Number(i.cost) > 0 ? "cst" : ""}">${!(Number(i.cost) > 0) ? (i.attributes?.check_currency ? "check currency" : "add") : money2(i.cost)}${Number(i.cost) > 0 ? ea : ""}</b>${Number(i.cost) > 0 ? origTxt(i.attributes?.cost_currency, i.attributes?.cost_original ?? i.attributes?.cost_jpy) : ""}${floorOnly ? ` · No price · floor <b class="val">${money(i.market)}${ea}</b>` : i.market == null ? " · No price" : qty > 1 || i.status === "sold" ? ` · Mkt <b class="${valC(i.market, i.cost)}">${money(i.market)}${ea}</b>` : ""}${i.msrp != null ? ` · Retail <b>${retailTxt(i.msrp)}</b>` : ""}</div>
      <div class="tags">${i.seq ? `<span class="tag ${i.seq.tens ? "ok" : ""}" title="Back-to-back certs ${esc(i.seq.certs[0])} to ${esc(i.seq.certs[i.seq.certs.length - 1])}">${i.seq.tens ? "Seq 10s" : i.seq.ids.length === 2 ? "Seq pair" : "Seq set"}</span>` : ""}${planTag(i)}${heldIn(i.id) ? `<span class="tag vio">${esc(heldIn(i.id))}</span>` : ""}${i.owner ? `<span class="tag blue">${esc(i.owner)}'s · not in totals</span>` : ""}${i.grader || i.grade ? `<span class="tag gold">${esc([i.grader, i.grade].filter(Boolean).join(" "))}</span>` : ""}${i.status === "in_transit" ? `<span class="tag blue">In transit</span>` : i.status === "listed" ? `<span class="tag vio">Listed ${esc(SELL_ON.find((x) => x[0] === i.listed_on)?.[1] || "")}</span>` : i.status === "sold" ? `<span class="tag ok">Sold</span>` : ""}${i.pop?.total ? `<span class="tag">Pop ${fmtN(i.pop.total)}</span>` : ""}</div></div>
    <div class="end"><div class="m num"><span class="${v == null ? "" : pl < 0 ? "under" : "val"}">${money(v)}</span>${(() => { const m = moverOf(i.id); return m ? ` <small class="mvm ${m.change > 0 ? "up" : "down"}" title="Price list ${esc(moversData.since)} → ${esc(moversData.to)}: ${money2(m.from)} → ${money2(m.to)}">${m.change > 0 ? "▲" : "▼"}${money(Math.abs(m.change))}</small>` : ""; })()}</div><div class="p num ${pl >= 0 ? "up" : "down"}">${pl == null ? "" : (pl >= 0 ? "+" : "") + money(pl)}</div></div></button>`;
}

// Old coin check: pick the type, weigh and measure, check the edge and magnet (all free), add close-ups
// (phone camera or a USB microscope), then one AI look for real-or-fake, variety, net grade and value.
const EDGES = [["lettered", "Lettered"], ["reeded", "Reeded (ridges)"], ["plain", "Plain"], ["ornamented", "Ornamented"], ["vine", "Vine & bars"], ["irregular", "Irregular / hand-cut"], ["seam", "Line around edge"]];
let coinSpecsCache = null, cc = null;
const blobB64 = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(b); });
function coinResult(o) {
  if (!o) return "";
  const icon = { ok: "✓", warn: "!", bad: "✗", missing: "·" };
  const free = (o.checks || []).map((c) => `<div class="ccrow ${c.status}"><b>${icon[c.status]}</b><span><b>${esc(c.check)}</b> ${esc(c.note)}</span></div>`).join("");
  const a = o.ai;
  const vcls = !a ? "" : a.verdict === "likely genuine" ? "ok" : a.verdict === "likely fake" ? "bad" : "warn";
  const list = (t, xs, cls) => xs?.length ? `<div class="sec-t">${t}</div>${xs.map((x) => `<div class="ccrow ${cls}"><b>${cls === "ok" ? "✓" : cls === "bad" ? "✗" : "•"}</b><span>${esc(x)}</span></div>`).join("")}` : "";
  return `${o.note ? `<div class="note" style="text-align:left">${esc(o.note)}</div>` : ""}${free}
    ${o.melt ? `<div class="note" style="text-align:left">Melt value <b class="num">${money2(o.melt)}</b> (never sell for less)</div>` : ""}
    ${a ? `<div class="ccv ${vcls}"><b>${esc(({ "likely genuine": "Looks right in the photos", "likely fake": "Signs it may not be genuine" })[a.verdict] || a.verdict)}</b><span>${a.confidence}% sure · an opinion from photos, not authentication</span></div>
      <div class="kv"><span>It is</span><b>${esc(a.identified)}</b></div>
      ${a.variety ? `<div class="kv"><span>Variety</span><b>${esc(a.variety)}</b></div>` : ""}
      <div class="kv"><span>Net grade</span><b>${esc(a.net_grade)}</b></div>
      <div class="kv"><span>Raw value</span><b class="num">${a.value_high ? `${money(a.value_low)} – ${money(a.value_high)}` : "—"}</b></div>
      ${a.value_basis ? `<div class="note" style="text-align:left">${esc(a.value_basis)}</div>` : ""}
      <div class="note" style="text-align:left">${esc(a.summary)}</div>
      ${list("Good signs", a.good_signs, "ok")}${list("Red flags", a.red_flags, "bad")}${list("Problems", a.problems, "warn")}${list("Next steps", a.next_steps, "")}` : ""}`;
}
async function coinSheet(i) {
  coinSpecsCache ||= await be.coinSpecs().catch(() => []);
  const prev = i.attributes?.coin_check || {};
  if (!cc || cc.id !== i.id) cc = { id: i.id, spec: prev.spec || "", meas: { ...(prev.meas || {}) }, shots: [] };
  let stream = null; const stopCam = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  const specOf = () => coinSpecsCache.find((x) => x.key === cc.spec);
  const chipRow = (id, opts, val) => `<div class="chips" id="${id}">${opts.map(([k, l]) => `<button class="chip ${String(val) === String(k) ? "on" : ""}" data-k="${k}">${l}</button>`).join("")}</div>`;
  openSheet(`<h3>Old coin check</h3>
    <div class="note" style="text-align:left;margin-top:0">${esc(i.title || "")}</div>
    <select class="in" id="ccType"><option value="">Coin type: let it guess from the title</option>${coinSpecsCache.map((x) => `<option value="${x.key}" ${x.key === cc.spec ? "selected" : ""}>${esc(x.name)} · ${esc(x.years)}</option>`).join("")}</select>
    <div class="note" id="ccSpec" style="text-align:left"></div>
    <div class="grid2"><input class="in" id="ccW" inputmode="decimal" placeholder="Weight (g)" value="${esc(cc.meas.weight ?? "")}"><input class="in" id="ccD" inputmode="decimal" placeholder="Size across (mm)" value="${esc(cc.meas.diameter ?? "")}"></div>
    <div class="sec-t">Edge</div>${chipRow("ccEdge", EDGES, cc.meas.edge)}
    <div class="sec-t">Magnet</div>${chipRow("ccMag", [["false", "Doesn't stick"], ["true", "Sticks"]], cc.meas.magnet)}
    <div class="sec-t">Ring <span style="text-transform:none;letter-spacing:0;font-weight:600;color:var(--dim)">· balance it on a fingertip and tap with another coin</span></div>${chipRow("ccRing", [["clear", "Rings clear"], ["dull", "Dull thud"]], cc.meas.ring)}
    <div id="ccFree" style="margin-top:10px"></div>
    <div class="sec-t">Close-ups <span style="text-transform:none;letter-spacing:0;font-weight:600;color:var(--dim)">· date, mint mark, fields, edge. Microscope shots are best</span></div>
    <div class="ccshots" id="ccShots"></div>
    <div class="grid2"><label class="btn sec small">${ic("camera")}Photo<input type="file" accept="image/*" ${CAP()} hidden id="ccFile"></label><button class="btn sec small" id="ccLiveBtn">${ic("camera")}Microscope / live</button></div>
    <div id="ccLive" class="hide"><video id="ccVid" autoplay playsinline muted style="width:100%;border-radius:12px;background:#000;margin-top:8px;max-height:44vh"></video>
      <div class="grid2"><button class="btn sec small hide" id="ccSwitch">Switch camera</button><button class="btn small" id="ccSnap">${ic("camera")}Capture</button></div><div class="note" id="ccLiveMsg">Plug in a USB microscope, then Switch camera.</div></div>
    <button class="btn" id="ccGo" style="margin-top:12px">${ic("bolt")}Check it with AI · uses 1 scan</button>
    <div id="ccOut">${prev.ai ? coinResult(prev) : ""}</div>`, async (r) => {
    let t = null;
    const free = async () => {
      const sp = specOf(); $("#ccSpec", r).textContent = sp ? `Real ones: ${sp.g} g · ${sp.mm[0]}–${sp.mm[1]} mm · ${sp.edge.join(" or ")} edge · ${sp.metal}` : "";
      try { const o = await be.coinCheck(i.id, { spec: cc.spec, meas: cc.meas, ai: false }); if (!cc.spec && o.spec) { cc.spec = o.spec; $("#ccType", r).value = o.spec; const s2 = specOf(); if (s2) $("#ccSpec", r).textContent = `Guessed: ${s2.name}. Real ones: ${s2.g} g · ${s2.mm[0]}–${s2.mm[1]} mm · ${s2.edge.join(" or ")} edge · ${s2.metal}`; }
        $("#ccFree", r).innerHTML = coinResult({ ...o, ai: null }); } catch (e) { $("#ccFree", r).innerHTML = `<div class="note">${esc(e.message)}</div>`; }
    };
    const later = () => { clearTimeout(t); t = setTimeout(free, 450); };
    const shots = () => { $("#ccShots", r).innerHTML = cc.shots.map((s, k) => `<div class="ccshot"><img src="${s.url}" alt=""><button data-k="${k}" aria-label="Remove">×</button></div>`).join("");
      $$("#ccShots button", r).forEach((b) => (b.onclick = () => { cc.shots.splice(Number(b.dataset.k), 1); shots(); })); };
    const addShot = async (blob, label) => { if (cc.shots.length >= 5) return toast("5 close-ups max"); const b = await shrinkFit(blob); cc.shots.push({ blob: b, url: URL.createObjectURL(b), label }); shots(); };
    $("#ccType", r).onchange = (e) => { cc.spec = e.target.value; free(); };
    $("#ccW", r).oninput = (e) => { cc.meas.weight = e.target.value.replace(",", ".") || null; later(); };
    $("#ccD", r).oninput = (e) => { cc.meas.diameter = e.target.value.replace(",", ".") || null; later(); };
    const chips = (id, key, conv = (x) => x) => $$(`#${id} .chip`, r).forEach((c) => (c.onclick = () => {
      const on = !c.classList.contains("on"); $$(`#${id} .chip`, r).forEach((x) => x.classList.remove("on")); if (on) c.classList.add("on");
      cc.meas[key] = on ? conv(c.dataset.k) : null; free(); }));
    chips("ccEdge", "edge"); chips("ccMag", "magnet", (x) => x === "true"); chips("ccRing", "ring");
    $("#ccFile", r).onchange = async (e) => { const f = e.target.files?.[0]; if (f) await addShot(f, "close-up"); e.target.value = ""; };
    $("#ccLiveBtn", r).onclick = async () => {
      if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) return toast("The live camera needs the app's secure page");
      $("#ccLive", r).classList.remove("hide");
      try { stream = await openCam("vi_coincam", [3840, 2160]); $("#ccVid", r).srcObject = stream; } catch (e) { $("#ccLiveMsg", r).textContent = "Couldn't open a camera: " + e.message; return; }
      wireSwitch($("#ccSwitch", r), "vi_coincam", [3840, 2160], () => stream, (s) => { stream = s; $("#ccVid", r).srcObject = s; }, (m) => ($("#ccLiveMsg", r).textContent = m));
    };
    $("#ccSnap", r).onclick = async () => {
      const v = $("#ccVid", r); if (!v.videoWidth) return;
      const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
      const b = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.92)); await addShot(b, "microscope close-up");
      $("#ccLiveMsg", r).textContent = `Captured ${v.videoWidth}×${v.videoHeight}`;
    };
    $("#ccGo", r).onclick = async () => {
      if (!(await be.hasConsent())) { stopCam(); await ensureConsent(); return coinSheet(i); }
      if (!cc.shots.length && !firstPhoto(i)) return toast("Add a close-up photo first");
      const b = $("#ccGo", r); b.disabled = true; b.textContent = "Checking…";
      try {
        const images = await Promise.all(cc.shots.map(async (s) => ({ data: await blobB64(s.blob), label: s.label })));
        const o = await be.coinCheck(i.id, { spec: cc.spec, meas: cc.meas, images, ai: true });
        $("#ccOut", r).innerHTML = coinResult(o); $("#ccOut", r).scrollIntoView({ behavior: "smooth", block: "start" });
        await refresh();
      } catch (e) { toast(e.message); }
      b.disabled = false; b.innerHTML = `${ic("bolt")}Check again with AI · uses 1 scan`;
    };
    shots(); free();
  }, { onClose: stopCam });
}

// Price at every grade, like the grading apps: pick a grading company, see Ungraded → 10 and what grading would make.
const GRADING_FEE = 25, GRADING_SHIP = 12, SELL_FEE = 0.13;
// "Should I grade it, and with whom?" Expected sale after grading, by grader, using condition odds.
// Fees are per-card estimates (Dec 2026); PSA's depends on the declared value.
const GRADER_FEE = { PSA: (v) => (v <= 500 ? 39.99 : v <= 1000 ? 59.99 : v <= 2500 ? 79.99 : 199), CGC: () => 20, BGS: () => 25, SGC: () => 18, TAG: () => 20, ACE: () => 15 };
const ODDS = { gem: { l: "Looks perfect", p: [0.5, 0.4, 0.1] }, clean: { l: "Clean", p: [0.15, 0.6, 0.25] }, wear: { l: "Some wear", p: [0.02, 0.28, 0.7] } };
function gradeCalc(i, grades, raw, odds) {
  const at = (gr) => grades.find((g) => !g.grader && g.grade === gr)?.price ?? null;
  const p9 = at("9"), p8 = at("8") ?? at("8.5"), p95 = at("9.5") ?? p9;
  if (raw == null || p9 == null) return null;
  const [a, b, c] = ODDS[odds].p, rawNet = raw * (1 - SELL_FEE);
  return [...new Set(grades.filter((g) => g.grader && g.grade === "10").map((g) => g.grader))].map((gr) => {
    const p10 = grades.find((g) => g.grader === gr && g.grade === "10")?.price ?? 0;
    const ten = gr === "BGS" ? a * 0.25 : a, ninefive = gr === "BGS" ? a * 0.75 : 0;   // BGS 10s are much harder; most land 9.5
    const ev = ten * p10 + ninefive * p95 + b * p9 + c * (p8 ?? p9 * 0.6);
    const fee = (GRADER_FEE[gr] || (() => 25))(p10), gain = ev * (1 - SELL_FEE) - fee - GRADING_SHIP - rawNet;
    return { gr, ev, fee, gain };
  }).sort((x, y) => y.gain - x.gain);
}
async function gradePanel(i, box) {
  if (!box || !be.gradePrices || i.owner) return;
  const draw = (grades, product) => {
    if (!grades?.length) { box.innerHTML = ""; return; }
    const graders = ["All", ...new Set(grades.map((g) => g.grader).filter(Boolean))];
    let pick = (i.grader || "").toUpperCase().match(/PSA|CGC|BGS|SGC|TAG|ACE/)?.[0] || "All";
    if (!graders.includes(pick)) pick = "All";
    const raw = grades.find((g) => g.grade === "raw")?.price ?? null;
    const mine = String(i.grade || "").replace(/[^\d.]/g, "");
    // Coins: rows are bands ("AU 50-58", "MS64"); yours is the highest band at or under your grade (AU58 → AU 50-58).
    const coinNum = parseInt(mine, 10), lo = (g) => parseInt(String(g.label).match(/\d+/)?.[0] ?? "", 10);
    const coinHere = i.category === "coins" && i.grade && !isNaN(coinNum) ? [...grades].filter((g) => !isNaN(lo(g)) && lo(g) <= coinNum).pop()?.label : null;
    const vintage = Number(i.year) && Number(i.year) < 2004;
    let odds = localStorage.getItem("vi_odds_" + i.id) || (vintage ? "wear" : "clean");
    const paint = () => {
      const calc = !i.grader && ["tcg", "sports_cards", "non_sports_cards"].includes(i.category) ? gradeCalc(i, grades, raw, odds) : null;
      const rows = grades.filter((g) => !g.grader || pick === "All" || g.grader === pick);
      box.innerHTML = `<div class="panel grades"><h4>Price by grade <span>${esc(product || "PriceCharting")}</span></h4>
        <div class="chips gchips"${graders.length < 2 ? ` style="display:none"` : ""}>${graders.map((g) => `<button class="chip ${g === pick ? "on" : ""}" data-g="${g}">${g}</button>`).join("")}</div>
        ${rows.map((g) => { const here = i.category === "coins" ? (i.grade ? g.label === coinHere : g.grade === "raw") : (i.grader ? (g.grade === mine || (mine === "10" && g.grade === "10" && (!g.grader || i.grader.toUpperCase().includes(g.grader)))) : g.grade === "raw");
          const gain = !i.grader && raw != null && g.grade !== "raw" ? g.price - raw - GRADING_FEE - GRADING_SHIP : null;
          return `<div class="kv grow${here ? " here" : ""}"><span>${esc(g.label)}${here ? " · yours" : ""}</span><b class="num">${money(g.price)}${gain != null && gain > 0 ? `<small class="gain"> +${money(gain)}</small>` : ""}</b></div>`; }).join("")}
        ${!i.grader && raw != null ? `<div class="note" style="text-align:left">Green = profit if it gets that grade, after $${GRADING_FEE} grading + $${GRADING_SHIP} shipping.</div>` : ""}
        ${calc?.length ? `<div class="sec-t" style="margin-top:12px">Should I grade it?</div>
          <div class="chips" id="gOdds">${Object.entries(ODDS).map(([k, o]) => `<button class="chip ${k === odds ? "on" : ""}" data-o="${k}">${o.l}</button>`).join("")}</div>
          <div class="ccv ${calc[0].gain > 0 ? "ok" : "warn"}" style="text-transform:none"><b>${calc[0].gain > 0 ? `Grade it with ${calc[0].gr}` : "Sell it raw"}</b><span>${calc[0].gain > 0 ? `+${money(calc[0].gain)} expected` : "grading costs more than it adds"}</span></div>
          ${calc.map((x) => `<div class="kv grow"><span>${x.gr} <small style="color:var(--dim)">fee ~$${x.fee.toFixed(0)}</small></span><b class="num ${x.gain > 0 ? "up" : "down"}">${x.gain > 0 ? "+" : ""}${money(x.gain)}</b></div>`).join("")}
          <div class="note" style="text-align:left">Expected profit vs selling raw, after grading fee, $${GRADING_SHIP} shipping and ${SELL_FEE * 100}% selling fees. Odds for "${ODDS[odds].l}": 10 ${ODDS[odds].p[0] * 100}% · 9 ${ODDS[odds].p[1] * 100}% · 8 ${ODDS[odds].p[2] * 100}%. Fees are estimates.</div>` : ""}</div>`;
      $$("#gOdds .chip", box).forEach((b) => (b.onclick = () => { odds = b.dataset.o; localStorage.setItem("vi_odds_" + i.id, odds); paint(); }));
      $$(".gchips .chip", box).forEach((b) => (b.onclick = () => { pick = b.dataset.g; paint(); }));
    };
    paint();
  };
  if (i.comps?.grades?.length) return draw(i.comps.grades, i.comps.product);
  if (!["tcg", "sports_cards", "non_sports_cards", "comics", "video_games", "coins"].includes(i.category)) return;
  box.innerHTML = `<button class="btn sec small" style="width:100%;margin-top:8px">${ic("chart")}Price at every grade</button>`;
  box.firstElementChild.onclick = async () => {
    box.innerHTML = `<div class="note">Looking up every grade…</div>`;
    try { const r = await be.gradePrices(i.id); if (!r?.grades?.length) { box.innerHTML = `<div class="note">No grade prices found for this one.</div>`; return; } draw(r.grades, r.product); }
    catch (e) { box.innerHTML = `<div class="note">${esc(e.message)}</div>`; }
  };
}
document.addEventListener("click", async (e) => { const b = e.target.closest?.("[data-seqok]"), i = b && items.find((x) => x.id === b.dataset.seqok); if (!i?.seq) return;
  const inSheet = !!b.closest(".seqbox"); b.disabled = true;
  try { await approveSet(i, W.needsOk(i)); if (inSheet) itemSheet(i.id); } catch (err) { b.disabled = false; toast(err.message); } });
document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-seq]"); if (b) { closeSheet(); itemSheet(b.dataset.seq); } });
function itemSheet(id) {
  const i = items.find((x) => x.id === id); if (!i) return;
  const c = i.comps;
  // Extra fields, readable: internal ones (shown elsewhere or machine-only) are hidden, the rest get plain labels.
  const ATTR_HIDE = new Set(["plan", "img_official", "img_src", "price_locked", "market_src", "comps", "legacy_id", "cost_src", "owner", "img_none_at", "coin_check"]);
  const ATTR_LABEL = { plan_why: "Plan note", plan_note: "Plan note", ppb: "Packs per box", pack_count: "Packs per box", cost_currency: "Paid in", cost_original: "Paid (original currency)", fx_rate: "Exchange rate", fx_date: "Exchange rate date", cost_jpy: "Paid (¥)", fx_jpy_usd: "¥ to $ rate", slip_price_jpy: "Slip price (¥)", order_no: "Order #", seller_sticker: "Seller sticker", whatnot_listing: "Whatnot listing" };
  const attrs = Object.entries(i.attributes || {}).filter(([k]) => !ATTR_HIDE.has(k) && !k.startsWith("_"))
    .map(([k, v]) => [ATTR_LABEL[k] || k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()), v]);
  openSheet(`${picOf(i) ? `<img class="hero" src="${esc(picOf(i))}" alt="">` : ""}${i.attributes?.img_official && firstPhoto(i) && urls[firstPhoto(i)] && picOf(i) !== urls[firstPhoto(i)] ? `<div style="display:flex;gap:6px;align-items:center;margin:-4px 0 8px;font-size:12px;color:var(--dim)"><img src="${esc(urls[firstPhoto(i)])}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:8px"> Your photo · clean picture from ${esc(i.attributes.img_official.source)}</div>` : ""}
    <div class="kicker" style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;font-weight:800;color:var(--mute)">${CAT[i.category]?.e || ""} ${esc(CAT[i.category]?.l || i.category)} · ${esc(i.sku || "")}</div>
    <h3>${esc(i.title || "Untitled")}</h3>
    <div class="tags" style="display:flex;gap:6px;flex-wrap:wrap">${i.grader || i.grade ? `<span class="tag gold">${esc([i.grader, i.grade].filter(Boolean).join(" "))}</span>` : ""}${i.cert ? `<span class="tag">Cert ${esc(i.cert)}</span>` : ""}<span class="tag">${esc(STATUS.find((s) => s[0] === i.status)?.[1] || i.status)}</span></div>
    ${i.seq ? `<div class="seqbox"><b>Sequential ${esc(i.grader || "")}${i.seq.tens?.length === i.seq.ids.length ? " 10s" : ""} · ${setWord(i.seq.ids.length)}</b>
      <div>Certs ${esc(i.seq.certs[0])}–${esc(i.seq.certs[i.seq.certs.length - 1].slice(-3))}. ${i.seq.tens ? "Back-to-back 10s are rare, so sell them together." : "Keep them together."}${i.seq.worth ? ` Singles add up to <b>${money2(i.seq.worth)}</b>${i.seq.paid ? `, you paid <b>${money2(i.seq.paid)}</b>` : ""}. No extra is added for the set.` : ""}</div>
      <div class="seqgo">${okBtn(i)}${i.seq.ids.filter((x) => x !== i.id).map((x) => items.find((y) => y.id === x)).filter(Boolean).map((y) => `<button class="chip" data-seq="${y.id}">Open ${esc(y.sku || y.title)}</button>`).join("")}</div></div>` : ""}
    ${i.attributes?.merge_prev ? `<div class="sub" style="margin-top:10px">Merged from ${(i.attributes.merged_from || []).length + 1} rows. <button class="btn small ghost" id="unMerge" style="width:auto;display:inline-block;margin:0 0 0 6px;padding:5px 10px">Unmerge</button></div>` : ""}
    ${!i.owner && i.status !== "sold" ? (() => { const p = W.planOf(i); return `<div class="sec-t" style="margin-top:14px">Plan <span style="text-transform:none;letter-spacing:0;font-weight:600;color:var(--dim)">· ${p.set ? "set by you" : "suggested: " + esc(p.why)}</span></div>
      <div class="chips seller-only" id="aPlan">${W.PLANS.map(([k, l]) => `<button class="chip ${p.plan === k ? "on" : ""}" data-k="${k}">${PLAN_E[k]} ${l}</button>`).join("")}</div>`; })() : ""}
    <div class="stats" style="margin-top:14px">
      <div class="stat"><div class="l">Worth</div><div class="v num ${i.market == null ? "" : Number(i.cost) > 0 && i.upside < 0 ? "under" : "val"}">${money(i.market)}</div>${(() => { const pc = priceConfidence(i); return pc.level ? `<div class="pconf ${pc.level}" title="How much to trust this price">● ${esc(pc.label)}${["thin", "guess"].includes(pc.level) ? ` · <a class="pcsold" target="_blank" rel="noopener" href="https://www.ebay.com/sch/i.html?_nkw=${enc(searchQ(i))}&LH_Sold=1&LH_Complete=1">check solds</a>` : ""}</div>` : ""; })()}</div>
      ${i.status !== "sold" && ((i.worth_lifted && i.comp_market == null) || !(Number(i.cost) > 0)) ? `<div class="stat" title="${!(Number(i.cost) > 0) ? "Add what you paid to see upside." : "No sales price found yet, so upside is unknown. The worth shown is only the least it's worth."}"><div class="l">Upside${!(Number(i.cost) > 0) ? ` <small>add cost</small>` : ""}</div><div class="v num" style="color:var(--mute)">—</div></div>` : `<div class="stat"><div class="l">${i.status === "sold" ? "Profit" : i.upside < 0 ? "Under cost" : "Upside"}</div><div class="v num ${((i.status === "sold" ? i.profit : i.upside) ?? 0) >= 0 ? "y" : "under"}">${money(i.status === "sold" ? i.profit : i.upside)}</div></div>`}</div>
    ${!(Number(i.cost) > 0) && i.status !== "sold" && !i.owner ? `<div id="paidQ" style="display:flex;align-items:center;gap:8px;margin:2px 0 8px;font-size:13px;color:var(--dim)">What did you pay${(i.qty || 1) > 1 ? ` for all ${i.qty}` : ""}? <input id="paidIn" class="cuin" inputmode="decimal" enterkeyhint="done" placeholder="$" style="width:90px"></div>` : ""}
    ${i.worth_lifted ? `<div class="note" style="text-align:left">${i.comp_market == null ? `No sales price found yet, so this shows the least it's worth: ${esc(i.worth_why)}. Refresh the price or type a value.` : `Comps ${money2(i.comp_market)} · worth floor: ${esc(i.worth_why)}`}</div>` : ""}
    ${priceCheckBox(i)}
    <div id="aGrades"></div>
    ${c?.melt ? `<div class="note" style="text-align:left">Melt value <b class="num">${money2(c.melt.value)}</b> · ${esc(c.melt.source)}</div>` : ""}
    ${c ? `<div class="est">Estimated price. Always double-check it yourself before you buy or sell.</div>` : ""}
    ${i.pop ? `<div class="panel"><h4>Population <span>${esc(i.pop.source)}</span></h4><div class="kv"><span>Graded ${esc(i.grade || "")}</span><b>${fmtN(i.pop.total)}</b></div><div class="kv"><span>Graded higher</span><b>${fmtN(i.pop.higher)}</b></div></div>` : ""}
    ${c ? `<div class="panel"><h4>Comps <span>${esc(c.source || "")}</span></h4><div class="kv"><span>Market${c.grade_label ? " (" + esc(c.grade_label) + ")" : ""}</span><b class="${valC(c.market, i.cost)}">${money(c.market)}</b></div>${c.low != null ? `<div class="kv"><span>Range</span><b>${money(c.low)} – ${money(c.high)}</b></div>` : ""}${c.live ? `<div class="kv"><span>Live on eBay</span><b>${c.live.count} from ${money(c.live.from)}</b></div>` : ""}</div>` : ""}
    ${i.market != null ? `<div class="est">Estimated price. Always double-check it yourself before you buy or sell.</div>` : ""}
    ${be.refreshPrices && !i.owner && !i.price_locked && i.status !== "sold" && !(i.type === "slab" && !i.grade) ? `<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><button class="chip" data-refresh-price="${i.id}">↻ Refresh price</button>${c?.at ? `<small style="color:var(--dim)">checked ${Math.max(0, Math.floor((Date.now() - Date.parse(c.at)) / 864e5))}d ago</small>` : ""}</div>` : ""}
    <dl class="dl">
      ${[["Set / series", i.set_name], ["Number", i.card_number], ["Brand", i.brand], ["Year", i.year], ["Variant", i.variant], ["Language", i.language], ["Condition", i.condition], ["Size", i.size], ["UPC", i.upc],
         ["Paid", Number(i.cost) > 0 ? money2(i.cost) + (i.qty > 1 ? ` × ${i.qty}` : "") : "not entered"], ["Bought on", SRC[i.source] || i.source], ["Location", i.location], ["Received", i.received_at ? niceDay(i.received_at) : null],
         ["Listed", i.list_price != null ? money2(i.list_price) + " on " + (SELL_ON.find((x) => x[0] === i.listed_on)?.[1] || i.listed_on || "") : null],
         ["Sold", i.sold_price != null ? money2(i.sold_price) + " on " + (SELL_ON.find((x) => x[0] === i.sold_on)?.[1] || i.sold_on || "") : null], ["Fees + ship", i.fees || i.ship_cost ? money2((i.fees || 0) + (i.ship_cost || 0)) : null],
         ...attrs].filter(([, v]) => v != null && v !== "" && typeof v !== "object").map(([k, v]) => `<dt>${esc(k)}</dt><dd${k === "Paid" && Number(i.cost) > 0 ? ` class="cst"` : ""}>${esc(v)}</dd>`).join("")}
    </dl>
    <div class="grid2" style="margin-top:8px">
      ${i.status !== "sold" ? `<button class="btn small" id="aSold">${ic("bolt")}Mark sold</button><button class="btn sec small" id="aList">${ic("tag")}${i.status === "listed" ? "Edit listing" : "Mark listed"}</button>${be.market ? `<button class="btn sec small" id="aMarket">🛒 List on Market</button>` : ""}` : ""}
      <button class="btn sec small" id="aShow">${ic("live")}Add to show</button>
      <button class="btn sec small" id="aCopy">${ic("doc")}Copy title</button>
      ${sameOrder(items, i).length > 1 ? `<button class="btn sec small seller-only" id="aSplit">${ic("tag")}Split box cost</button>` : ""}
      <button class="btn sec small" id="aLoc">${ic("box")}Location</button>
      ${i.grader && certHunt(i.cert).length ? `<button class="btn sec small" id="aHunt">${ic("search")}Find cert online</button>` : ""}
      ${["coins", "currency", "bullion"].includes(i.category) && be.coinCheck ? `<button class="btn sec small" id="aCoin">${ic("search")}Old coin check${i.attributes?.coin_check?.ai ? " ✓" : ""}</button>` : ""}
      ${W.isBox(i) ? `<button class="btn sec small" id="aPpb">${ic("box")}Packs/box${W.packsPerBox(i) ? " " + W.packsPerBox(i) : ""}</button>` : ""}
      ${i.status === "in_transit" ? `<button class="btn sec small" id="aIn">${ic("check")}In hand</button>` : ""}
    </div>`, (r) => {
    $("#aSold", r)?.addEventListener("click", () => sellSheet(i));
    $("#aSplit", r)?.addEventListener("click", () => splitSheet(i));
    $("#aHunt", r)?.addEventListener("click", () => huntSheet(i));
    $("#aList", r)?.addEventListener("click", () => listSheet(i));
    $("#aMarket", r)?.addEventListener("click", () => listOnMarket(i, mkCtx()));
    $("#aShow", r).onclick = () => pickShowFor([i.id]);
    gradePanel(i, $("#aGrades", r));
    $("#aCoin", r)?.addEventListener("click", () => coinSheet(i));
    $$("#aPlan .chip", r).forEach((c) => (c.onclick = async () => {
      const attrs = { ...(i.attributes || {}) }; const k = c.dataset.k;
      if (i.seq && k === "wheel") { await approveSet(i, W.needsOk(i) || attrs.plan !== "wheel"); return itemSheet(i.id); }   // a set goes on or off as a whole
      if (attrs.plan === k) delete attrs.plan; else attrs.plan = k; // tapping your own choice again goes back to the suggestion
      await be.updateItem(i.id, { attributes: attrs }); if (wheel) wheel.picks = null; await refresh(); itemSheet(i.id);
    }));
    // Quick cost: type what you paid (total for the row), saved per unit like Check-up's "paid $" box.
    const pin = $("#paidIn", r);
    if (pin) {
      const savePaid = async () => {
        const v = num(pin.value); if (!(v > 0)) return;
        try { await be.updateItem(i.id, { cost: Math.round((v / Math.max(i.qty || 1, 1)) * 100) / 100 }); await refresh(); itemSheet(i.id); toast("Cost saved"); }
        catch (e) { toast(e.message); }
      };
      pin.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); savePaid(); } });
      pin.addEventListener("change", savePaid);
    }
    $("#aCopy", r).onclick = () => { navigator.clipboard?.writeText(listingTitle(i)); toast("Listing title copied"); };
    $("#aLoc", r).onclick = async () => { const v = prompt("Where is it? (box, binder, shelf)", i.location || ""); if (v === null) return; await be.updateItem(i.id, { location: v }); await refresh(); itemSheet(i.id); };
    $("#aPpb", r)?.addEventListener("click", async () => {
      const v = prompt(`Packs in one box (${W.BOX_PRESETS.map(([l, n]) => l + " " + n).join(", ")})`, W.packsPerBox(i) || ""); if (v === null) return;
      const n = Math.round(num(v)); if (!(n > 0)) return toast("Enter a number of packs");
      await be.updateItem(i.id, { attributes: { ...(i.attributes || {}), packs_per_box: n } }); await refresh(); itemSheet(i.id);
    });
    $("#unMerge", r)?.addEventListener("click", async () => {
      const u = planUnmerge(i, mergedItems); if (!u) return;
      if (!confirm(`Split this back into ${u.extras.length + 1} rows, each with its own cost?`)) return;
      try { await be.updateItem(u.keep.id, u.keep.patch); for (const x of u.extras) await be.updateItem(x.id, x.patch); toast("Unmerged"); await refresh(); itemSheet(i.id); }
      catch (e) { toast(e.message); }
    });
    $("#aIn", r)?.addEventListener("click", async () => { await be.updateItem(i.id, { status: "in_hand", received_at: new Date().toISOString().slice(0, 10) }); await refresh(); itemSheet(i.id); });
  });
}
function listingTitle(i) {
  return [i.year, i.brand, i.title, i.set_name, i.card_number && "#" + i.card_number, i.variant, i.grader && i.grade ? `${i.grader} ${i.grade}` : i.condition, i.size && "Size " + i.size]
    .filter(Boolean).join(" ").replace(/\s+/g, " ").slice(0, 80);
}
function sellSheet(i, showId = null, after = null, opts = {}) {
  openSheet(`<h3>Sold: ${esc(i.title || "")}</h3>
    <div class="chips" style="margin:10px -18px 0;padding:0 18px" id="soOn">${SELL_ON.map(([k, l]) => `<button class="chip ${k === (opts.on || "whatnot") ? "on" : ""}" data-k="${k}">${l}</button>`).join("")}</div>
    <div class="grid3"><div class="field"><label>Sold for $</label><input class="in num" id="soP" inputmode="decimal" value="${opts.price ?? i.list_price ?? ""}"></div>
      <div class="field"><label>Fees $</label><input class="in num" id="soF" inputmode="decimal" placeholder="auto"></div>
      <div class="field"><label>Ship $</label><input class="in num" id="soS" inputmode="decimal"></div></div>
    ${showId ? `<div class="field"><label>Buyer</label><input class="in" id="soB" placeholder="username"></div>` : ""}
    <div class="note" id="soCalc"></div>
    <button class="btn" id="soGo">Save sale</button>`, (r) => {
    let on = opts.on || "whatnot"; if (opts.on) setTimeout(() => r.querySelector("#soOn .chip.on")?.scrollIntoView({ inline: "center", block: "nearest" }), 50);
    const feePct = { whatnot: 0.08 + 0.029, ebay: 0.1325, tiktok: 0.08, mercari: 0.10, facebook: 0.05, market: 0 }; // rough defaults; editable
    const calc = () => {
      const p = num($("#soP").value) || 0, f = $("#soF").value === "" ? +(p * (feePct[on] || 0)).toFixed(2) : num($("#soF").value), s = num($("#soS").value) || 0;
      const pr = p - f - s - (i.cost || 0) * (i.qty || 1);
      $("#soCalc").innerHTML = p ? `Fees ~${money2(f)} · profit <b class="${pr >= 0 ? "up" : "down"}">${money2(pr)}</b>` : "";
      return { p, f, s };
    };
    $$("#soOn .chip", r).forEach((c) => (c.onclick = () => { on = c.dataset.k; $$("#soOn .chip", r).forEach((x) => x.classList.toggle("on", x === c)); calc(); }));
    ["#soP", "#soF", "#soS"].forEach((s) => ($(s, r).oninput = calc));
    $("#soGo", r).onclick = async () => {
      const { p, f, s } = calc(); if (!p) return toast("Enter the sale price");
      await be.sellItem(i.id, { price: p, on, fees: f, ship: s, show: showId, buyer: $("#soB")?.value.trim() || null });
      closeSheet(); toast("Sale saved ✓"); await refresh(); after?.();
    };
  });
}
function listSheet(i) {
  openSheet(`<h3>Listing</h3>
    <div class="chips" style="margin:10px -18px 0;padding:0 18px" id="liOn">${SELL_ON.map(([k, l]) => `<button class="chip ${(i.listed_on || "ebay") === k ? "on" : ""}" data-k="${k}">${l}</button>`).join("")}</div>
    <div class="field"><label>Asking $</label><input class="in num" id="liP" inputmode="decimal" value="${i.list_price ?? i.market ?? ""}"></div>
    <div class="field"><label>Title to paste</label><input class="in" id="liT" value="${esc(listingTitle(i))}"></div>
    <button class="btn" id="liGo">Save</button>`, (r) => {
    let on = i.listed_on || "ebay";
    $$("#liOn .chip", r).forEach((c) => (c.onclick = () => { on = c.dataset.k; $$("#liOn .chip", r).forEach((x) => x.classList.toggle("on", x === c)); }));
    $("#liGo", r).onclick = async () => { await be.updateItem(i.id, { status: "listed", list_price: num($("#liP").value), listed_on: on }); navigator.clipboard?.writeText($("#liT").value); closeSheet(); toast("Listed ✓ title copied"); refresh(); };
  });
}

// ====================================================================== SHOWS
function showTotals(sh) {
  const its = (sh.show_items || []).map((si) => ({ si, it: items.find((i) => i.id === si.item_id) })).filter((x) => x.it);
  const cost = its.reduce((a, x) => a + siUnits(x.si, x.it).cost, 0);
  const market = its.reduce((a, x) => a + siUnits(x.si, x.it).market, 0);
  const sold = its.filter((x) => x.si.sold_price != null);
  const soldSum = sold.reduce((a, x) => a + Number(x.si.sold_price), 0);
  const profit = sold.reduce((a, x) => a + (x.it.profit ?? (Number(x.si.sold_price) - (x.it.cost || 0) * (x.it.qty || 1))), 0);
  return { its, cost, market, soldN: sold.length, soldSum, profit };
}
function drawShows() {
  const box = $("#showsBox");
  if (openShowId) return drawShow(shows.find((s) => s.id === openShowId));
  box.innerHTML = `${be.obsSetup ? `<div class="sec-t">Stream tools</div>
    <div class="sttools">
      <button class="btn sec sttool" id="stObs">${ic("live")}Set up my OBS</button>
      <button class="btn sec sttool" id="stChase">${ic("cards")}Chase board</button>
      <button class="btn sec sttool" id="stZoom">${ic("search")}Camera zoom</button>
      <button class="btn sec sttool" id="stSlab">${ic("scan")}Slab check</button>
      <button class="btn sec sttool" id="stTick">${ic("box")}Pack chase ticker</button>
      <button class="btn sec sttool" id="stVoice"><span class="ic">🎙</span>Voice control</button>
      <button class="btn sec sttool" id="stPull" style="grid-column:1/-1;flex-direction:row">📋 Log a pull</button>
    </div><div class="cpnote" id="stMsg"></div>` : be.stageLink ? `<div class="sec-t">Stream tools</div>
    <div class="sttools">
      <button class="btn sec sttool" id="stSlab">${ic("scan")}Slab check</button>
      <button class="btn sec sttool" id="stLink">${ic("live")}Stream overlay</button>
      <button class="btn sec sttool" id="stChase">${ic("cards")}Chase board</button>
      <button class="btn sec sttool" id="stPull">${ic("doc")}Log a pull</button>
    </div>` : ""}
    <div class="showhead"><div class="sec-t">Your shows</div><button class="chip on" id="newShow">+ New show</button></div>
    ${shows.length ? shows.map((sh) => { const t = showTotals(sh); return `<button class="showcard" data-id="${sh.id}">
      <div class="h"><b>${sh.status === "live" ? `<span class="live-dot"></span>` : ""}${esc(sh.name)}</b><span class="tag ${sh.status === "live" ? "bad" : sh.status === "done" ? "ok" : ""}">${sh.status === "live" ? "LIVE" : sh.status === "done" ? "Done" : "Planning"}</span></div>
      <div class="sub" style="color:var(--mute);font-size:13px;margin-top:3px">${esc(sh.platform)} · ${esc(sh.format)}${sh.starts_at ? " · " + new Date(sh.starts_at).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""}</div>
      <div class="meta"><span><b class="num">${t.its.length}</b>items</span><span><b class="num cst">${money(t.cost)}</b>cost</span><span><b class="num ${valC(t.market, t.cost)}">${money(t.market)}</b>market</span><span><b class="num ${t.profit >= 0 ? "up" : "down"}">${t.soldN ? money(t.profit) : "—"}</b>profit</span></div></button>`; }).join("")
      : `<div class="cpnote">None yet. Make one to plan what you'll sell.</div>`}`;
  if ($("#stObs")) {
    $("#stObs").onclick = async () => { const m = $("#stMsg"); m.textContent = "Connecting to OBS…"; m.classList.remove("bad");
      try { const x = await be.obsSetup(); m.innerHTML = `✓ OBS is set up (${esc(x.scenes.join(", "))}). ${x.done.map(esc).join(" · ")}`; } catch (e) { m.textContent = e.message; m.classList.add("bad"); } };
    $("#stZoom").onclick = () => openZoom();
    $("#stTick").onclick = () => openTicker();
    $("#stVoice").onclick = () => openVoice();
  }
  if ($("#stChase")) { $("#stChase").onclick = () => openChase().catch((e) => toast(e.message)); $("#stPull").onclick = () => openPulls(); }
  if ($("#stLink")) $("#stLink").onclick = () => overlaySheet();
  if ($("#stSlab")) {
    $("#stSlab").onclick = async () => { if (!be.certLookup) return toast("Slab check is coming to this version soon"); try { await openSlabCheck(slabTools()); } catch (e) { toast(e.message); } };
  }
  $("#newShow").onclick = () => newShowSheet();
  $$("#showsBox .showcard").forEach((b) => (b.onclick = () => { openShowId = b.dataset.id; drawShows(); window.scrollTo({ top: 0 }); }));
}
// Online: the overlay is a link that goes in OBS (or any stream app with a browser source) on whatever computer streams.
async function overlaySheet() {
  const url = await be.stageLink(storeId);
  openSheet(`<h3>Stream overlay</h3><div class="sub" style="margin-bottom:10px">Scan a slab on your phone and the card shows up on your stream.</div>
    <div class="field"><label>Your overlay link</label><input class="in" id="ovU" readonly value="${esc(url)}"></div>
    <button class="btn" id="ovC">Copy link</button>
    <ol style="padding-left:20px;line-height:1.7;margin:14px 0"><li>In OBS: Sources → + → Browser</li><li>Paste the link. Whatnot or TikTok (tall): width 1080, height 1920. YouTube or eBay (wide): width 1920, height 1080</li><li>Tap the test button below</li></ol>
    <button class="btn sec" id="ovT">Show a test card</button><h4 style="margin:16px 0 6px">Recent pulls column</h4><button class="btn ghost" id="ovP">Copy recent pulls link</button><div class="cpnote" id="ovM">Keep this link private: anyone who has it can see what you scan.</div>`, (r) => {
    $("#ovC", r).onclick = async () => { try { await navigator.clipboard.writeText(url); toast("Copied"); } catch { $("#ovU", r).select(); toast("Press and hold the link to copy it"); } };
    $("#ovP", r).onclick = async () => { try { await navigator.clipboard.writeText(await be.stageLink(storeId, "pulls.html")); toast("Copied. Add it to OBS as a second Browser source"); } catch { toast("Couldn't copy on this browser"); } };
    $("#ovT", r).onclick = async () => { const m = $("#ovM", r); m.textContent = "Sending…";
      try { const x = await be.livePush({ title: "Test card", set: "Your overlay works", grader: "PSA", grade: "10", price: 100, pop: { total: 1234, higher: 0 }, ladder: [{ label: "Raw", price: 20 }, { label: "PSA 9", price: 45 }, { label: "PSA 10", price: 100, now: true }] }, storeId); m.textContent = x.shown ? "✓ It's on your stream." : "Sent, but no overlay is open. Add the link to OBS and try again."; } catch (e) { m.textContent = e.message; } };
  });
}
function newShowSheet(addIds = []) {
  openSheet(`<h3>New show</h3>
    <div class="field"><label>Name</label><input class="in" id="nsN" placeholder="Sunday night vintage wheel"></div>
    <div class="grid2"><div class="field"><label>Platform</label><select class="in" id="nsP">${["whatnot", "tiktok", "instagram", "facebook", "youtube", "other"].map((p) => `<option>${p}</option>`).join("")}</select></div>
      <div class="field"><label>Format</label><select class="in" id="nsF">${["auction", "wheel", "break", "buy_now", "mixed"].map((p) => `<option>${p}</option>`).join("")}</select></div></div>
    <div class="field"><label>When</label><input class="in" id="nsW" type="datetime-local"></div>
    <button class="btn" id="nsGo">Create show</button>`, (r) => {
    $("#nsGo", r).onclick = async () => {
      const name = $("#nsN").value.trim() || "Untitled show";
      const sh = await be.createShow(storeId, { name, platform: $("#nsP").value, format: $("#nsF").value, starts_at: $("#nsW").value ? new Date($("#nsW").value).toISOString() : null });
      if (addIds.length) toast(await addToShowOk({ id: sh.id, format: $("#nsF").value }, addIds, 0));
      closeSheet(); openShowId = sh.id; await refresh();
    };
  });
}
function drawShow(sh) {
  if (!sh) { openShowId = null; return drawShows(); }
  const t = showTotals(sh);
  const its = t.its.sort((a, b) => a.si.position - b.si.position);
  $("#showsBox").innerHTML = `<button class="chip" id="shBack" style="margin-bottom:10px">‹ All shows</button>
    <div class="h" style="display:flex;justify-content:space-between;align-items:center"><div style="font:800 22px -apple-system,system-ui">${sh.status === "live" ? `<span class="live-dot"></span>` : ""}${esc(sh.name)}</div>
      <select class="in" id="shSt" style="width:auto;padding:8px 10px;font-size:14px">${[["planning", "Planning"], ["live", "Live now"], ["done", "Done"]].map(([k, l]) => `<option value="${k}" ${sh.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    <div class="stats" style="margin-top:12px">
      <div class="stat"><div class="l">Run cost</div><div class="v num cst">${money(t.cost)}</div></div>
      <div class="stat"><div class="l">Market</div><div class="v num ${valC(t.market, t.cost)}">${money(t.market)}${lossTag(t.market, t.cost)}</div></div>
      <div class="stat"><div class="l">Sold ${t.soldN}/${its.length}</div><div class="v num">${money(t.soldSum)}</div></div>
      <div class="stat"><div class="l">Profit</div><div class="v num ${t.profit >= 0 ? "y" : ""}">${money(t.profit)}</div></div></div>
    ${sh.wheel ? `<div class="note" style="text-align:left">${sh.wheel.cfg.spots} spots × ${money2(sh.wheel.cfg.price)} · gross ${money(sh.wheel.summary.gross)} · net ${money(sh.wheel.summary.net)} · breakeven ${money2(+sh.wheel.summary.breakeven.toFixed(2))}/spot${sh.wheel.summary.gaps?.length ? " · still to buy: " + sh.wheel.summary.gaps.map((g) => g.count + " " + g.tier).join(", ") : ""}</div>` : ""}
    <div class="grid2"><button class="btn small" id="shAdd">${ic("plus")}Add items</button><button class="btn sec small" id="shCopy">${ic("doc")}Copy run sheet</button>
      <button class="btn sec small" id="shPick">${ic("check")}Pick list</button><button class="btn sec small" id="shCsv">${ic("doc")}Whatnot CSV</button></div>
    <div class="sec-t">Run sheet · tap a row when it sells</div>
    ${its.length ? its.map(({ si, it }, n) => `<div class="runrow ${si.sold_price != null ? "sold" : ""}" data-id="${it.id}">
        <div class="pos">${n + 1}</div>${picOf(it) ? `<img src="${esc(picOf(it))}" alt="">` : `<div class="ph">${CAT[it.category]?.e || ""}</div>`}
        <div class="t"><div>${esc(it.title)}</div><div>${esc([si.tier ? W.TIERS.find((t) => t[0] === si.tier)?.[1] : null, (si.units ?? 1) > 1 ? "×" + si.units : null, it.grader && it.grade ? it.grader + " " + it.grade : it.condition, "cost " + money2(+siUnits(si, it).cost.toFixed(2)), "mkt " + money(siUnits(si, it).market)].filter(Boolean).join(" · "))}</div>
          <div style="font-size:12px;font-weight:700" class="${si.sold_price != null ? "up" : ""}">${si.sold_price != null ? `Sold ${money2(si.sold_price)}${si.buyer ? " · @" + esc(si.buyer) : ""}` : ""}</div></div>
        <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end"><input class="in num sb" inputmode="decimal" placeholder="start $" value="${si.start_bid ?? ""}" data-id="${it.id}">
          <button class="chip" data-rm="${it.id}" style="padding:4px 9px;font-size:12px">Remove</button></div></div>`).join("")
      : `<div class="empty">${ic("box")}<b>Empty run sheet</b>Add in-hand items to plan this show.</div>`}
    <button class="btn danger small" id="shDel">${ic("trash")}Delete show</button>`;
  paintIcons($("#showsBox"));
  $("#shBack").onclick = () => { openShowId = null; drawShows(); };
  $("#shSt").onchange = async (e) => { await be.updateShow(sh.id, { status: e.target.value }); refresh(); };
  $("#shAdd").onclick = () => addItemsSheet(sh);
  $("#shPick").onclick = () => pickListSheet(sh);
  $("#shCsv").onclick = () => whatnotCsvSheet(sh);
  $("#shCopy").onclick = () => { navigator.clipboard?.writeText(its.map(({ si, it }, n) => `${n + 1}. ${listingTitle(it)}${si.start_bid ? " | start $" + si.start_bid : ""}`).join("\n")); toast("Run sheet copied"); };
  $("#shDel").onclick = async () => { if (!confirm("Delete this show? Items stay in inventory.")) return; await be.deleteShow(sh.id); openShowId = null; refresh(); };
  $$("#showsBox .sb").forEach((inp) => { inp.onclick = (e) => e.stopPropagation(); inp.onchange = () => be.updateShowItem(sh.id, inp.dataset.id, { start_bid: num(inp.value) }); });
  $$("#showsBox [data-rm]").forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); await be.removeFromShow(sh.id, b.dataset.rm); refresh(); }));
  $$("#showsBox .runrow").forEach((r) => (r.onclick = () => { const it = items.find((i) => i.id === r.dataset.id); if (it && it.status !== "sold") sellSheet(it, sh.id); else if (it) itemSheet(it.id); }));
}
function addItemsSheet(sh) {
  const inShow = new Set((sh.show_items || []).map((x) => x.item_id));
  const avail = items.filter((i) => (i.status === "in_hand" || i.status === "listed") && !inShow.has(i.id));
  const sel = new Set();
  openSheet(`<h3>Add to ${esc(sh.name)}</h3><p style="color:var(--mute);margin:0">${avail.length} in-hand items</p>
    <div class="list" id="pick">${avail.map((i) => rowHtml(i).replace('class="row"', 'class="row pickrow"').replace("</button>", `<span class="check">${ic("check")}</span></button>`)).join("") || `<div class="empty">Nothing in hand to add.</div>`}</div>
    <button class="btn" id="pkGo" disabled>Add selected</button>`, (r) => {
    $$(".pickrow", r).forEach((row) => (row.onclick = () => { const id = row.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id); row.classList.toggle("sel"); $("#pkGo").disabled = !sel.size; $("#pkGo").textContent = sel.size ? `Add ${sel.size} item${sel.size > 1 ? "s" : ""}` : "Add selected"; }));
    $$(".check svg", r).forEach((s) => { s.style.width = "14px"; s.style.height = "14px"; });
    $("#pkGo", r).onclick = async () => { const msg = await addToShowOk(sh, [...sel], (sh.show_items || []).length); closeSheet(); toast(msg); refresh(); };
  });
}
function pickShowFor(ids) {
  const open = shows.filter((s) => s.status !== "done");
  if (!open.length) { show("shows"); return newShowSheet(ids); }
  openSheet(`<h3>Add to which show?</h3>${open.map((s) => `<button class="showcard" data-id="${s.id}"><div class="h"><b>${esc(s.name)}</b><span class="tag">${(s.show_items || []).length} items</span></div></button>`).join("")}`, (r) => {
    $$(".showcard", r).forEach((b) => (b.onclick = async () => { const sh = shows.find((s) => s.id === b.dataset.id); const msg = await addToShowOk(sh, ids, (sh.show_items || []).length); closeSheet(); toast(`${sh.name}: ${msg}`); refresh(); }));
  });
}

// ====================================================================== WHEEL BUILDER
// Builds a Whatnot Surprise Set wheel from what's in hand: tiers, gaps, the money, then commits it to a show.
const pct = (v) => (v == null || !isFinite(v) ? "—" : Math.round(v * 100) + "%");
const storeFees = () => { const st = stores.find((s) => s.id === storeId) || {}; return st.fees || st.settings?.fees || st.settings || {}; };
const WKEY = "vi_wheel";
let wheel = null; // { cfg, picks, fees }
function wheelLoad() {
  if (wheel) return wheel;
  const saved = JSON.parse(localStorage.getItem(WKEY) || "null");
  const f = storeFees();
  wheel = saved || { cfg: { ...W.DEFAULTS }, picks: null, fees: { fee_pct: f.fee_pct ?? 8, proc_pct: f.proc_pct ?? 2.9, proc_fixed: f.proc_fixed ?? 0.3 } };
  wheel.cfg = { ...W.DEFAULTS, ...wheel.cfg };
  return wheel;
}
// Combined spots are kept apart too, so re-picking or changing the recipe never undoes them.
const wheelSave = () => { if (wheel.picks) wheel.combos = wheel.picks.filter((x) => x.parts); localStorage.setItem(WKEY, JSON.stringify(wheel)); };
function wheelPool() { return W.pool(items, shows, wheel.cfg); }
// Keep saved picks only while they still point at usable units; otherwise auto-pick fresh.
function wheelPicks(p) {
  if (wheel.picks) {
    wheel.picks = W.cleanPicks(wheel.picks, p.ok);
    return wheel.picks;
  }
  wheel.picks = W.autoPick(p.ok, wheel.cfg, W.cleanPicks(wheel.combos, p.ok)); wheelSave(); return wheel.picks;
}

function openWheel() { wheelLoad(); $("#invMain").hidden = true; $("#wheelBox").hidden = false; drawWheel(); window.scrollTo({ top: 0 }); }
function closeWheel() { $("#invMain").hidden = false; $("#wheelBox").hidden = true; drawInv(); }

function drawWheel() {
  wheelLoad();
  const c = wheel.cfg, p = wheelPool(), picks = wheelPicks(p);
  const a = W.analyze(picks, p.ok, c, wheel.fees);
  const advice = W.gapAdvice(a, c);
  const byId = new Map(p.ok.map((u) => [u.it.id, u]));
  // Picks priced off 2-4 sales or a guess: buyers see that value, so flag it (round 31).
  const shaky = (it) => it.market >= 20 && !it.price_locked && ["thin", "guess"].includes(priceConfidence(it).level);
  const partIts = (x) => W.slotOf(x, byId).xs.map((y) => y.u.it), shakyPicks = picks.filter((x) => partIts(x).some(shaky));
  // Cost saved as 0 usually means "not entered" (Check-up counts it as no cost). Say so: profit reads high, and cheapest-first picks favor them.
  const noCost = picks.filter((x) => partIts(x).some((it) => !(Number(it.cost) > 0) && !(Number(it.cost_total) > 0)));
  const noCostBy = (t) => noCost.filter((x) => x.tier === t).length;
  const shakyVal = shakyPicks.reduce((s, x) => s + W.slotOf(x, byId).xs.filter((y) => shaky(y.u.it)).reduce((a, y) => a + y.n * (y.u.unitMarket ?? 0), 0) * x.units, 0);
  const sizes = [...new Set([100, 250, 500, c.spots])].sort((x, y) => x - y);
  const cmp = sizes.map((s) => { const cs = W.scaled(c, s); const pk = s === c.spots ? picks : W.autoPick(p.ok, cs, picks.filter((x) => x.parts)); return { s, a: W.analyze(pk, p.ok, cs, wheel.fees) }; });
  const fld = (id, label, val, extra = "") => `<label class="wf"><span>${label}</span><input class="in num" id="${id}" inputmode="decimal" value="${val ?? ""}" ${extra}></label>`;
  const tierRows = (t) => picks.filter((x) => x.tier === t).map((x) => {
    const u = byId.get(x.id), it = u.it, s = W.slotOf(x, byId), multi = !!x.parts;
    return `<div class="wrow" data-id="${it.id}">
      ${picOf(it) ? `<img src="${esc(picOf(it))}" alt="">` : `<i>${CAT[it.category]?.e || "🔹"}</i>`}
      <div class="wt"><b>${esc(multi ? W.slotTitle(s.xs.map((y) => ({ it: y.u.it, n: y.n }))) : it.title)}</b><span>${multi ? `<em class="wone">1 spot</em> ${esc(s.xs.map((y) => y.u.it.sku).filter(Boolean).slice(0, 4).join(", "))}${s.xs.length > 4 ? ` +${s.xs.length - 4}` : ""}` : esc([it.sku, it.grader && it.grade ? it.grader + " " + it.grade : null, u.broken ? `${u.ppb}/box` : null, it.location].filter(Boolean).join(" · "))}</span></div>
      ${s.max > 1 ? `<input class="in num wu" inputmode="numeric" value="${x.units}" data-id="${it.id}" title="units">` : ""}
      <div class="wn"><b class="cst">${money2(+(s.unitCost * x.units).toFixed(2))}</b><span>mkt <b class="${valC(s.unitMarket, s.unitCost)}">${money2(+(s.unitMarket * x.units).toFixed(2))}</b>${s.xs.some((y) => shaky(y.u.it)) ? ` <em class="wshaky" title="${esc(priceConfidence(it).label)}">thin</em>` : ""}</span></div>
      <button class="wx ${multi ? "on" : ""}" data-comb="${it.id}" title="Put more in this spot" aria-label="Put more in this spot">+</button><button class="wx" data-swap="${it.id}" title="Swap">⇄</button><button class="wx" data-rm="${it.id}" title="Remove">✕</button></div>`;
  }).join("");
  $("#wheelBox").innerHTML = `<button class="chip" id="wBack" style="margin-bottom:10px">‹ Inventory</button>
    <h2 style="margin:0 0 10px">Wheel Builder</h2>
    <div class="chips" id="wSpots">${[100, 250, 500].map((s) => `<button class="chip ${c.spots === s ? "on" : ""}" data-s="${s}">${s} spots</button>`).join("")}
      <input class="in num" id="wSpotsC" inputmode="numeric" placeholder="custom" value="${[100, 250, 500].includes(c.spots) ? "" : c.spots}" style="width:86px;padding:7px 10px;font-size:14px"></div>
    <div class="wsimple">
      <div class="wline"><span>$ per spot</span><input class="in num" id="wPrice" inputmode="decimal" value="${c.price ?? ""}">
        <span>Chase</span><input class="in num" id="wHigh" inputmode="numeric" value="${c.high ?? ""}">
        <span>Mid</span><input class="in num" id="wMid" inputmode="numeric" value="${c.mid ?? ""}"></div>
      <div class="wnote">Low spots fill the rest automatically: ${a.want.low}${a.want.binder ? ` · ${a.want.binder} binder` : ""}</div>
    </div>
    ${c.spots > 500 ? `<div class="note" style="text-align:left">Whatnot caps a Surprise Set at 500 items: run this as ${Math.ceil(c.spots / 500)} sets.</div>` : ""}

    <div class="wresult">
      <div class="wbig ${a.net >= 0 ? "up" : "down"}">${a.net >= 0 ? "Profit" : "Loss"} ${money(Math.abs(a.net))}</div>
      <div class="wflow">You spend <b class="cst">${money(a.totalCost)}</b> → take in <b>${money(a.gross - a.fees)}</b> after Whatnot fees</div>
      <div class="wnote">Buyers get <b>${money2(+a.evSpot.toFixed(2))}</b> of value per ${money2(c.price)} spot on average · you break even at <b>${money2(+a.breakeven.toFixed(2))}</b> a spot</div>
      ${shakyPicks.length ? `<div class="wnote" style="color:#f5b84a">${shakyPicks.length} pick${shakyPicks.length > 1 ? "s have" : " has"} a shaky price (${money(shakyVal)} of value, marked <em class="wshaky">thin</em>). Check real solds before you post the value.</div>` : ""}
      ${noCost.length ? `<div class="wnote" style="color:#f5b84a">${noCost.length} pick${noCost.length > 1 ? "s have" : " has"} no cost entered (counted as $0), so real profit is lower. Add costs, or swap them out if they're not free.</div>` : ""}
      ${a.gapCost ? `<div class="wnote" style="color:var(--gold)">Includes ${money(a.gapCost)} of stuff you still need to buy (below)</div>` : ""}
    </div>

    ${advice.length || p.boxesNoCount.length ? `<div class="sec-t">Still need</div><div class="wgap">
      ${advice.map((g) => `<div>${esc(g.text)}${g.alt ? ` <span>${esc(g.alt)}</span>` : ""} <b>~${money(g.cost)}</b></div>`).join("")}
      ${p.boxesNoCount.length ? `<div><button class="chip wsm" id="wPpb">${p.boxesNoCount.length} box${p.boxesNoCount.length > 1 ? "es" : ""} need a pack count →</button> <span>so their packs can go in the wheel</span></div>` : ""}
    </div>` : ""}

    <div class="sec-t">What's in it</div>
    ${W.TIERS.map(([t, l]) => `<details class="wtier"><summary><b>${l}</b><span>${a.have[t]}/${a.want[t]}${a.have[t] < a.want[t] ? ` · <em>${a.want[t] - a.have[t]} short</em>` : " ✓"}</span>
        <span class="wtv">${noCostBy(t) && noCostBy(t) === picks.filter((x) => x.tier === t).length ? "no costs entered" : `<b class="cst">${money(a.cost[t])}</b> cost${noCostBy(t) ? ` (${noCostBy(t)} without)` : ""}`} · <b class="${valC(a.mkt[t], a.cost[t])}">${money(a.mkt[t])}</b> value</span></summary>
        <div class="wlist">${tierRows(t) || `<div class="wempty">Nothing picked.</div>`}</div><button class="chip wsm" data-add="${t}" style="margin-top:6px">+ Add</button></details>`).join("")}
    ${a.want.binder ? `<div class="wtier wtier-flat"><b>Binders</b><span>${a.want.binder} × <b class="${valC(c.binderValue, c.binderCost)}">${money(c.binderValue)}</b> value · <b class="cst">${money(c.binderCost)}</b> to make</span></div>` : ""}

    <details class="wadv"><summary>More numbers & settings</summary>
      <div class="wsum">
        <div><span>Gross sales</span><b>${money(a.gross)}</b></div>
        <div><span>Whatnot fees</span><b>${money(a.fees)}</b></div>
        <div><span>ROI</span><b>${pct(a.roi)}</b></div>
        <div><span>Margin</span><b>${pct(a.margin)}</b></div>
        <div><span>Cost / spot</span><b class="cst">${money2(+a.costSpot.toFixed(2))}</b></div>
        <div><span>Value / price</span><b>${pct(a.evRatio)}</b></div>
      </div>
      <div class="wcmp"><table><tr><th></th>${cmp.map((x) => `<th><button class="chip ${x.s === c.spots ? "on" : ""}" data-s="${x.s}">${x.s}</button></th>`).join("")}</tr>
        ${[["Cost", (a) => money(a.totalCost)], ["Profit", (a) => money(a.net)], ["Breakeven", (a) => money2(+a.breakeven.toFixed(2))], ["To buy", (a) => a.gaps.reduce((s, g) => s + g.count, 0) || "—"]]
          .map(([l, f]) => `<tr><td>${l}</td>${cmp.map((x) => `<td class="num ${l === "Cost" ? "cst" : ""}">${f(x.a)}</td>`).join("")}</tr>`).join("")}</table></div>
      <div class="wgrid">${fld("wBind", "Binders", c.binders)}${fld("wBindV", "Binder value $", c.binderValue)}${fld("wBindC", "Binder cost $", c.binderCost)}${fld("wSup", "Supplies/spot $", c.supplies)}</div>
      <div class="wgrid">${fld("wHighMin", "Chase ≥ $", c.highMin)}${fld("wLowMax", "Low < $", c.lowMax)}${fld("wMargin", "Target margin %", c.marginTarget == null ? "" : Math.round(c.marginTarget * 100))}<span></span></div>
      ${a.priceForMargin ? `<div class="wnote">Charge ${money2(+a.priceForMargin.toFixed(2))} a spot for ${Math.round(c.marginTarget * 100)}% margin</div>` : ""}
      <div class="wgrid">${fld("wFee", "Whatnot %", wheel.fees.fee_pct)}${fld("wProc", "Processing %", wheel.fees.proc_pct)}${fld("wFix", "Per sale $", wheel.fees.proc_fixed)}<span></span></div>
      <div class="wgrid">${fld("wGL", "Buy low at $", c.gapLowCost)}${fld("wGM", "Buy mid at $", c.gapMidCost)}${fld("wGH", "Buy chase at $", c.gapHighCost)}<span></span></div>
    </details>

    <div class="wfoot">${p.missing.length ? `<button class="chip wsm" id="wMiss">${p.missing.length} skipped: no cost or market</button>` : ""}${p.held.length ? `<span>${p.held.length} already in other shows</span>` : ""}${p.kept.hold || p.kept.grade ? `<button class="chip wsm" id="wKept">${PLAN_E.hold} ${p.kept.hold || 0} hold · ${PLAN_E.grade} ${p.kept.grade || 0} grade, kept out</button>` : ""}</div>
    <div class="grid2" style="margin-top:12px"><button class="btn sec small" id="wAuto">${ic("spark")}Re-pick</button><button class="btn small" id="wCommit" ${picks.length ? "" : "disabled"}>${ic("live")}Commit wheel</button></div>`;
  paintIcons($("#wheelBox"));

  const set = (k, v) => { c[k] = v; wheel.picks = null; wheelSave(); drawWheel(); };
  $("#wBack").onclick = closeWheel;
  $$("#wheelBox [data-s]").forEach((b) => (b.onclick = () => { const s = +b.dataset.s; Object.assign(c, W.scaled(c, s)); wheel.picks = null; wheelSave(); drawWheel(); }));
  $("#wSpotsC").onchange = (e) => { const s = Math.round(num(e.target.value)); if (s > 0) { Object.assign(c, W.scaled(c, s)); wheel.picks = null; wheelSave(); drawWheel(); } };
  const bind = (id, k, f = (v) => v) => ($("#" + id).onchange = (e) => { const v = num(e.target.value); set(k, v == null ? null : f(v)); });
  bind("wPrice", "price"); bind("wHigh", "high", Math.round); bind("wMid", "mid", Math.round);
  bind("wHighMin", "highMin"); bind("wLowMax", "lowMax"); bind("wSup", "supplies"); bind("wMargin", "marginTarget", (v) => v / 100);
  bind("wBind", "binders", Math.round); bind("wBindV", "binderValue"); bind("wBindC", "binderCost");
  $("#wKept")?.addEventListener("click", () => { closeWheel(); Object.assign(inv, { view: "list", status: "in_hand", plan: "hold" }); drawInv(); });
  bind("wGL", "gapLowCost"); bind("wGM", "gapMidCost"); bind("wGH", "gapHighCost");
  const fee = (id, k) => ($("#" + id).onchange = (e) => { wheel.fees[k] = num(e.target.value) ?? 0; wheelSave(); drawWheel(); });
  fee("wFee", "fee_pct"); fee("wProc", "proc_pct"); fee("wFix", "proc_fixed");
  $("#wAuto").onclick = () => { wheel.picks = null; wheelSave(); drawWheel(); toast("Re-picked from inventory"); };
  $$("#wheelBox [data-rm]").forEach((b) => (b.onclick = () => { wheel.picks = picks.filter((x) => x.id !== b.dataset.rm); wheelSave(); drawWheel(); }));
  $$("#wheelBox .wu").forEach((inp) => (inp.onchange = () => { const x = picks.find((y) => y.id === inp.dataset.id); const max = W.slotOf(x, byId).max; x.units = Math.max(1, Math.min(max, Math.round(num(inp.value) || 1))); wheelSave(); drawWheel(); }));
  $$("#wheelBox [data-comb]").forEach((b) => (b.onclick = () => combineSheet(b.dataset.comb)));
  $$("#wheelBox [data-swap]").forEach((b) => (b.onclick = () => wheelPicker(picks.find((x) => x.id === b.dataset.swap).tier, b.dataset.swap)));
  $$("#wheelBox [data-add]").forEach((b) => (b.onclick = () => wheelPicker(b.dataset.add, null)));
  $("#wPpb")?.addEventListener("click", () => openSheet(`<h3>Packs per box</h3><p style="color:var(--mute);margin:0 0 8px">Tap how many packs are in each box.</p>
    ${p.boxesNoCount.map((it) => `<div style="padding:8px 0;border-top:1px solid var(--line)"><b style="font-size:14px">${esc(it.title)}</b><div class="sub">${esc(it.sku || "")}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${W.BOX_PRESETS.map(([l, v]) => `<button class="chip wsm" data-ppb="${it.id}" data-v="${v}">${v} <span style="opacity:.6">${esc(l)}</span></button>`).join("")}<button class="chip wsm" data-ppb="${it.id}" data-v="?">Other</button></div></div>`).join("")}`,
    (r) => $$("[data-ppb]", r).forEach((b) => (b.onclick = async () => {
      const it = items.find((i) => i.id === b.dataset.ppb); let v = b.dataset.v;
      if (v === "?") { v = prompt("Packs in one box", ""); if (!v) return; }
      v = Math.round(num(v)); if (!(v > 0)) return toast("Enter a number of packs");
      await be.updateItem(it.id, { attributes: { ...(it.attributes || {}), packs_per_box: v } });
      b.closest("div[style]").remove(); wheel.picks = null; await refresh(); toast(`${v} packs per box saved`);
    }))));
  $$("#wheelBox [data-ppb]").forEach((b) => (b.onclick = async () => {
    const it = items.find((i) => i.id === b.dataset.ppb); let v = b.dataset.v;
    if (v === "?") { v = prompt("Packs in one box", ""); if (!v) return; }
    v = Math.round(num(v)); if (!(v > 0)) return toast("Enter a number of packs");
    await be.updateItem(it.id, { attributes: { ...(it.attributes || {}), packs_per_box: v } });
    wheel.picks = null; await refresh(); toast(`${it.sku}: ${v} packs per box`);
  }));
  $("#wMiss")?.addEventListener("click", () => openSheet(`<h3>Skipped items</h3><p style="color:var(--mute);margin:0">Add a cost and market value to use them in a wheel.</p>
    <div class="list">${p.missing.map(rowHtml).join("")}</div>`, (r) => $$(".row", r).forEach((x) => (x.onclick = () => itemSheet(x.dataset.id)))));
  $("#wCommit").onclick = () => wheelCommitSheet(a);
}

// Combine: anything else in the pool can share this spot (a sequential set, a slab + packs, 3 packs...).
function combineSheet(id) {
  const p = wheelPool(), byId = new Map(p.ok.map((u) => [u.it.id, u])), pick = wheel.picks.find((x) => x.id === id); if (!pick) return;
  const others = W.usedIds(wheel.picks.filter((x) => x !== pick && x.parts)), sel = new Map(W.partsOf(pick).map((x) => [x.id, x.n]));
  const lead = byId.get(id).it, mates = (lead.seq?.ids || []).filter((x) => x !== id && byId.has(x) && !others.has(x));
  let tier = pick.tier, q = "";
  const list = p.ok.filter((u) => !others.has(u.it.id)).sort((a, b) => (sel.has(b.it.id) - sel.has(a.it.id)) || (mates.includes(b.it.id) - mates.includes(a.it.id)) || b.unitMarket - a.unitMarket);
  openSheet(`<h3>What's in this spot?</h3><p class="sub" style="margin:0 0 8px">Pick everything the winner gets together.</p>
    <div class="chips" id="cbTier">${W.TIERS.map(([t, l]) => `<button class="chip" data-t="${t}">${t === "high" ? "Main prize" : l}</button>`).join("")}</div>
    ${mates.length ? `<button class="chip" id="cbSeq" style="margin-top:8px">+ Whole sequential ${setWord(mates.length + 1)}</button>` : ""}
    <input class="in" id="cbQ" placeholder="Search" style="margin:8px 0">
    <div class="list" id="cbList"></div>
    <div class="cbfoot"><span id="cbSum" class="num"></span><button class="btn" id="cbGo">Save spot</button></div>`, (r) => {
    const draw = () => {
      $$("#cbTier .chip", r).forEach((b) => b.classList.toggle("on", b.dataset.t === tier));
      const hit = invSearch(list.map((u) => u.it), q.toLowerCase());
      $("#cbList", r).innerHTML = list.filter((u) => sel.has(u.it.id) || !q || hit(u.it)).slice(0, 80).map((u) => { const n = sel.get(u.it.id);
        return `<div class="row cbrow ${n ? "sel" : ""}" data-id="${u.it.id}"><div class="mid"><div class="a">${esc(u.it.title)}</div><div class="b">${esc([u.it.sku, u.it.grader && u.it.grade ? u.it.grader + " " + u.it.grade : null, u.units > 1 ? u.units + (u.broken ? " packs" : " units") : null].filter(Boolean).join(" · "))}</div></div>
          ${n && u.units > 1 ? `<label class="cbn">× <input class="in num" inputmode="numeric" value="${n}" aria-label="How many per spot"></label>` : ""}<div class="end"><div class="m num ${valC(u.unitMarket, u.unitCost)}">${money(u.unitMarket)}</div></div><span class="check">${ic("check")}</span></div>`; }).join("");
      const s = W.slotOf({ parts: [...sel].map(([i, n]) => ({ id: i, n })) }, byId);
      $("#cbSum", r).innerHTML = s ? `${sel.size} item${sel.size > 1 ? "s" : ""} · cost <b class="cst">${money2(+s.unitCost.toFixed(2))}</b> · worth <b class="${valC(s.unitMarket, s.unitCost)}">${money2(+s.unitMarket.toFixed(2))}</b>` : "Nothing picked";
      $("#cbGo", r).disabled = !s;
      $$(".cbrow", r).forEach((el) => (el.onclick = (e) => { if (e.target.closest(".cbn")) return; const k = el.dataset.id; sel.has(k) ? sel.delete(k) : sel.set(k, 1); draw(); }));
      $$(".cbn input", r).forEach((inp) => (inp.onchange = () => { const k = inp.closest(".cbrow").dataset.id; sel.set(k, Math.max(1, Math.min(byId.get(k).units, Math.round(num(inp.value) || 1)))); draw(); }));
      $$(".check svg", r).forEach((s2) => { s2.style.width = "14px"; s2.style.height = "14px"; });
    };
    $$("#cbTier .chip", r).forEach((b) => (b.onclick = () => { tier = b.dataset.t; draw(); }));
    $("#cbSeq", r)?.addEventListener("click", () => { mates.forEach((x) => sel.has(x) || sel.set(x, 1)); sel.has(id) || sel.set(id, 1); draw(); });
    $("#cbQ", r).oninput = (e) => { q = e.target.value.trim(); draw(); };
    $("#cbGo", r).onclick = () => {
      const parts = [...sel].map(([i, n]) => ({ id: i, n })), at = wheel.picks.indexOf(pick);
      const next = wheel.picks.filter((x) => x === pick || !sel.has(x.id));   // things picked on their own move into this spot
      next[next.indexOf(pick)] = { id: parts[0].id, tier, units: pick.units, parts };
      wheel.picks = W.cleanPicks(next, p.ok); wheelSave(); closeSheet(); drawWheel(); toast(at >= 0 && parts.length > 1 ? `${parts.length} items in one spot` : "Spot saved");
    };
    draw();
  });
}

// Swap (replace one pick) or add, from units not already in the wheel. All tiers are reachable; the given tier is listed first.
function wheelPicker(tier, replaceId) {
  const p = wheelPool(), used = W.usedIds(wheel.picks);
  const list = p.ok.filter((u) => !used.has(u.it.id)).sort((x, y) => (x.tier === tier ? 0 : 1) - (y.tier === tier ? 0 : 1) || x.unitCost - y.unitCost);
  openSheet(`<h3>${replaceId ? "Swap for" : "Add to " + W.TIERS.find((t) => t[0] === tier)[1]}</h3>
    <div class="list">${list.map((u) => `<button class="row wpick" data-id="${u.it.id}"><div class="mid"><div class="a">${esc(u.it.title)}</div>
      <div class="b">${esc([u.it.sku, W.TIERS.find((t) => t[0] === u.tier)[1], u.units > 1 ? u.units + " units" : null].filter(Boolean).join(" · "))}</div></div>
      <div class="end"><div class="m num cst">${money2(+u.unitCost.toFixed(2))}</div><div class="p num ${valC(u.unitMarket, u.unitCost)}">mkt ${money2(+u.unitMarket.toFixed(2))}</div></div></button>`).join("") || `<div class="empty">Nothing else in hand with a cost and market.</div>`}</div>`, (r) => {
    $$(".wpick", r).forEach((b) => (b.onclick = () => {
      const u = p.ok.find((x) => x.it.id === b.dataset.id);
      const units = replaceId ? Math.min(u.units, wheel.picks.find((x) => x.id === replaceId).units) : Math.min(u.units, Math.max(1, wheel.cfg.spots));
      wheel.picks = wheel.picks.filter((x) => x.id !== replaceId);
      wheel.picks.push({ id: u.it.id, tier, units });
      wheelSave(); closeSheet(); drawWheel();
    }));
  });
}

function wheelCommitSheet(a) {
  const c = wheel.cfg;
  const d = new Date(); const label = d.toLocaleDateString([], { month: "short", day: "numeric" });
  openSheet(`<h3>Commit wheel</h3>
    <p style="color:var(--mute);margin:0 0 6px">${a.have.high + a.have.mid + a.have.low} items${a.have.binder ? ` + ${a.have.binder} binder${a.have.binder > 1 ? "s" : ""}` : ""} into a new show. They're held for it and drop out of other wheels.</p>
    <div class="field"><label>Show name</label><input class="in" id="wcN" value="${esc(`Wheel ${c.spots} × $${c.price} · ${label}`)}"></div>
    <div class="field"><label>When</label><input class="in" id="wcW" type="datetime-local"></div>
    <button class="btn" id="wcGo">Commit and make pick list</button>`, (r) => {
    $("#wcGo", r).onclick = async () => {
      $("#wcGo", r).disabled = true;
      try {
        const sh = await be.createShow(storeId, { name: $("#wcN").value.trim() || "Wheel", platform: "whatnot", format: "wheel",
          starts_at: $("#wcW").value ? new Date($("#wcW").value).toISOString() : null,
          wheel: { cfg: c, fees: wheel.fees, summary: { cost: a.totalCost, market: a.totalMkt, gross: a.gross, net: a.net, breakeven: a.breakeven, ev: a.evSpot, gaps: a.gaps }, slots: wheel.picks.filter((x) => x.parts) } });
        const order = { high: 0, mid: 1, low: 2 };
        const ps = [...wheel.picks].sort((x, y) => order[x.tier] - order[y.tier]);
        const all = ps.flatMap((x) => W.partsOf(x).map((y) => ({ id: y.id, units: y.n * x.units, tier: x.tier })));
        await be.addToShow(storeId, sh.id, all.map((x) => x.id), 0);
        for (const x of all) await be.updateShowItem(sh.id, x.id, { units: x.units, tier: x.tier });
        wheel.picks = null; wheel.combos = []; wheelSave();
        closeSheet(); await refresh(); closeWheel(); openShowId = sh.id; show("shows");
        toast("Wheel committed ✓"); pickListSheet(shows.find((s) => s.id === sh.id));
      } catch (e) { $("#wcGo", r).disabled = false; toast("Didn't commit: " + e.message, 6000); }
    };
  });
}

// What a show row costs/is worth, counting broken-down boxes by the packs actually used.
function siUnits(si, it) { const u = W.unitsOf(it); const units = si.units ?? u.units; return { units, cost: (u.unitCost ?? 0) * units, market: (u.unitMarket ?? 0) * units, u }; }

// The combined spot this item is part of in a committed wheel (only while everything in it is still in the show), or null.
function setIn(sh, it) {
  const s = (sh.wheel?.slots || []).find((x) => x.parts.some((y) => y.id === it.id)); if (!s) return null;
  const inn = new Set((sh.show_items || []).map((x) => x.item_id)), xs = s.parts.map((y) => ({ it: items.find((i) => i.id === y.id), n: y.n }));
  return xs.every((x) => x.it && inn.has(x.it.id)) ? { xs, units: s.units } : null;
}
function pickListLines(sh) {
  const order = { high: 0, mid: 1, low: 2 };
  const rows = (sh.show_items || []).map((si) => ({ si, it: items.find((i) => i.id === si.item_id) })).filter((x) => x.it)
    .sort((a, b) => String(a.it.location || "~").localeCompare(String(b.it.location || "~")) || (order[a.si.tier] ?? 3) - (order[b.si.tier] ?? 3));
  const b = sh.wheel?.cfg?.binders | 0;
  const binderLine = b ? [{ loc: "Binders", line: `Make ${b} Vault Decks binder${b > 1 ? "s" : ""} (${money(sh.wheel.cfg.binderValue)} value each)`, tier: "binder" }] : [];
  return [...binderLine, ...rows.map(({ si, it }) => {
    const { units, u } = siUnits(si, it);
    const what = u.broken ? `open ${Math.ceil(units / u.ppb)} box${Math.ceil(units / u.ppb) > 1 ? "es" : ""} → ${units} packs` : units > 1 ? `pull ${units}` : "pull 1", st = setIn(sh, it);
    return { loc: it.location || "No location", line: `${it.sku} · ${listingTitle(it)} · ${what}${st ? ` · same spot as ${st.xs.filter((x) => x.it.id !== it.id).map((x) => x.it.sku).join(", ")}` : ""}`, tier: si.tier };
  })];
}
function pickListSheet(sh) {
  if (!sh) return;
  const lines = pickListLines(sh);
  const groups = [...new Set(lines.map((l) => l.loc))];
  const text = `${sh.name}\n` + groups.map((g) => `\n${g}\n` + lines.filter((l) => l.loc === g).map((l) => `[ ] ${l.line}`).join("\n")).join("\n");
  openSheet(`<h3>Pick list</h3><p style="color:var(--mute);margin:0">${esc(sh.name)} · ${lines.length} lines, sorted by location</p>
    <div class="picklist">${groups.map((g) => `<div class="sec-t">${esc(g)}</div>${lines.filter((l) => l.loc === g).map((l) => `<label class="pl"><input type="checkbox"><span>${esc(l.line)}</span>${l.tier ? `<em>${esc(l.tier === "binder" ? "Binder" : W.TIERS.find((t) => t[0] === l.tier)?.[1] || "")}</em>` : ""}</label>`).join("")}`).join("")}</div>
    <div class="grid2"><button class="btn sec small" id="plCopy">${ic("doc")}Copy</button><button class="btn sec small" id="plPrint">${ic("doc")}Print</button></div>`, (r) => {
    $("#plCopy", r).onclick = () => { navigator.clipboard?.writeText(text); toast("Pick list copied"); };
    $("#plPrint", r).onclick = () => { const w = window.open("", "_blank"); if (!w) return toast("Allow pop-ups to print"); w.document.write(`<title>${esc(sh.name)}</title><pre style="font:14px/1.5 -apple-system,system-ui;white-space:pre-wrap">${esc(text)}</pre>`); w.document.close(); w.print(); };
  });
}

// Whatnot CSV: Whatnot's template columns vary by account, so the app fills the header row from the template the seller downloads
// from Seller Hub (Inventory > upload). Values that must match Whatnot's lists (category, type, shipping profile) are typed once and saved.
function whatnotCsvSheet(sh) {
  const st = stores.find((s) => s.id === storeId) || {};
  const cfg = { category: "Trading Card Games", subcategory: "Pokémon Cards", type: "", shipping: "", condition_raw: "", condition_slab: "", header: null, ...(st.settings?.whatnot_csv || {}) };
  const mapped = cfg.header ? cfg.header.map((h) => [h, W.fieldFor(h)]) : [];
  const f = (id, l, v, ph = "") => `<div class="field"><label>${l}</label><input class="in" id="${id}" value="${esc(v || "")}" placeholder="${esc(ph)}"></div>`;
  openSheet(`<h3>Whatnot CSV</h3>
    <p style="color:var(--mute);margin:0 0 8px;font-size:14px">In Whatnot Seller Hub, open Inventory, tap the upload icon and download the CSV template once. Load it here; the app fills its columns. Then upload the file on that same screen, as drafts or for this show.</p>
    <label class="btn sec small" style="display:flex;justify-content:center">${ic("doc")}${cfg.header ? "Replace template" : "Load Whatnot template (.csv)"}<input type="file" accept=".csv,text/csv" id="wtF" hidden></label>
    ${cfg.header ? `<div class="wcols">${mapped.map(([h, k]) => `<span class="${k ? "on" : ""}">${esc(h)}</span>`).join("")}</div>` : ""}
    <div class="grid2">${f("wtC", "Category", cfg.category)}${f("wtS", "Sub Category", cfg.subcategory)}</div>
    <div class="grid2">${f("wtT", "Type", cfg.type, "as in the template")}${f("wtP", "Shipping profile", cfg.shipping, "as in the template")}</div>
    <div class="grid2">${f("wtR", "Condition (raw/sealed)", cfg.condition_raw)}${f("wtG", "Condition (slabs)", cfg.condition_slab)}</div>
    <button class="btn" id="wtGo" ${cfg.header ? "" : "disabled"}>${ic("doc")}Download CSV</button>`, (r) => {
    const keep = async (patch) => { const settings = { ...(st.settings || {}), whatnot_csv: { ...cfg, ...patch } }; await be.updateStore(st.id, { settings }); stores = await be.stores(); };
    const vals = () => ({ category: $("#wtC").value.trim(), subcategory: $("#wtS").value.trim(), type: $("#wtT").value.trim(), shipping: $("#wtP").value.trim(), condition_raw: $("#wtR").value.trim(), condition_slab: $("#wtG").value.trim() });
    $("#wtF", r).onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      const header = W.parseCsvHeader(await file.text());
      if (!header.length || !header.some(W.fieldFor)) return toast("That doesn't look like Whatnot's template", 5000);
      await keep({ ...vals(), header }); whatnotCsvSheet(sh);
    };
    $("#wtGo", r).onclick = async () => {
      const v = vals(); await keep(v);
      const price = sh.wheel?.cfg?.price ?? null;
      const rows = (sh.show_items || []).map((si) => ({ si, it: items.find((i) => i.id === si.item_id) })).filter((x) => x.it).filter(({ it }) => { const st = setIn(sh, it); return !st || st.xs[0].it.id === it.id; }).map(({ si, it }) => {
        const { units, u } = siUnits(si, it), st = setIn(sh, it);
        if (st) return { category: v.category, subcategory: v.subcategory, type: v.type, shipping: v.shipping, title: W.slotTitle(st.xs).slice(0, 80),
          description: st.xs.map(({ it: x, n }) => `${n > 1 ? n + "x " : ""}${listingTitle(x)}${x.cert ? ` Cert ${x.cert}` : ""}`).join(" · "), quantity: st.units, price: si.start_bid ?? price ?? "", condition: it.grader ? v.condition_slab : v.condition_raw,
          sku: st.xs.map((x) => x.it.sku).join("+"), cost: st.xs.reduce((s, x) => s + x.n * (W.unitsOf(x.it).unitCost ?? 0), 0).toFixed(2) };
        return {
          category: v.category, subcategory: v.subcategory, type: v.type, shipping: v.shipping,
          title: listingTitle(it).slice(0, 80) + (u.broken ? " (pack)" : ""),
          description: [it.title, it.set_name, it.card_number && "#" + it.card_number, it.variant, it.grader && it.grade ? `${it.grader} ${it.grade}` : it.condition, it.cert && "Cert " + it.cert, it.language].filter(Boolean).join(" · "),
          quantity: units, price: si.start_bid ?? price ?? "", condition: it.grader ? v.condition_slab : v.condition_raw,
          sku: it.sku, cost: u.unitCost != null ? u.unitCost.toFixed(2) : "",
        };
      });
      const bw = sh.wheel?.cfg;
      if (bw?.binders) rows.unshift({ category: v.category, subcategory: v.subcategory, type: v.type, shipping: v.shipping, title: "Vault Decks Binder",
        description: "Vault Decks 3D-printed card binder", quantity: bw.binders, price: price ?? "", condition: v.condition_raw, sku: "VD-BINDER", cost: Number(bw.binderCost || 0).toFixed(2) });
      const blob = new Blob([W.buildCsv(cfg.header, rows)], { type: "text/csv" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${sh.name.replace(/[^\w.-]+/g, "_")}_whatnot.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast(`${rows.length} rows ready for Whatnot`);
    };
  });
}

// ====================================================================== STORE / MORE
const priceTxt = (p) => !p || p.pricecharting === "unknown" ? "Checking…" : `PriceCharting ${p.pricecharting} · eBay ${p.ebay}`;
// Warn once per app open when no price source works, so items logged with no market value aren't a mystery.
let priceWarned = false;
async function warnPrices() {
  if (priceWarned || !be?.local) return; priceWarned = true;
  const p = (await be.status().catch(() => null))?.prices;
  if (p && p.checked && p.pricecharting !== "ok" && p.ebay !== "ok") toast(`Market prices are off: PriceCharting ${p.pricecharting}, eBay ${p.ebay}. Items log without a market value until the keys are fixed.`, 9000);
}
// Step-by-step guides for anyone: numbered steps, a button to the exact page, and Paste.
function guide(steps, url, label = "Open the site") {
  return `<details class="guide"><summary>Show me how, step by step</summary><ol>${steps.map((x) => `<li>${x}</li>`).join("")}</ol>${url ? `<a class="chip" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} ↗</a>` : ""}</details>`;
}
function wirePaste(r) {
  $$("[data-paste]", r).forEach((b) => (b.onclick = async () => {
    try { const t = (await navigator.clipboard.readText()).trim(); if (!t) return toast("Nothing copied yet"); $("#" + b.dataset.paste, r).value = t; toast("Pasted ✓"); }
    catch { toast("Tap the box and paste (hold → Paste)"); }
  }));
}
const MAIL_STEPS = {
  iCloud: [["Tap <b>Open Apple ID</b> below and sign in.", "Tap <b>Sign-In and Security</b>.", "Tap <b>App-Specific Passwords</b>, then the <b>+</b>.", "Name it <b>Vault Decks</b> and tap Create.", "Copy the code it shows (looks like abcd-efgh-ijkl-mnop).", "Come back here, tap <b>Paste</b>, then <b>Connect</b>."], "https://account.apple.com/account/manage", "Open Apple ID"],
  Gmail: [["Your Google account needs <b>2-Step Verification</b> on (Google asks you to turn it on if it's off).", "Tap <b>Open Google</b> below and sign in.", "Type <b>Vault Decks</b> as the app name and tap Create.", "Copy the 16-letter code it shows.", "Come back here, tap <b>Paste</b>, then <b>Connect</b>."], "https://myaccount.google.com/apppasswords", "Open Google"],
  Outlook: [["Your Microsoft account needs <b>two-step verification</b> on.", "Tap <b>Open Microsoft</b> below and sign in.", "Tap <b>Advanced security options</b>.", "Under App passwords, tap <b>Create a new app password</b>.", "Copy the code it shows.", "Come back here, tap <b>Paste</b>, then <b>Connect</b>."], "https://account.microsoft.com/security", "Open Microsoft"],
  Yahoo: [["Tap <b>Open Yahoo</b> below and sign in.", "Tap <b>Generate app password</b> (or Manage app passwords).", "Name it <b>Vault Decks</b> and tap Generate.", "Copy the code.", "Come back here, tap <b>Paste</b>, then <b>Connect</b>."], "https://login.yahoo.com/account/security", "Open Yahoo"],
  AOL: [["Tap <b>Open AOL</b> below and sign in.", "Tap <b>Generate app password</b>.", "Name it <b>Vault Decks</b> and tap Generate.", "Copy the code.", "Come back here, tap <b>Paste</b>, then <b>Connect</b>."], "https://login.aol.com/account/security", "Open AOL"],
};
// Paste keys here instead of editing files. They go to this PC's secrets file; the app never shows them again.
function keysSheet(p) {
  const st = (v) => v === "ok" ? `<b style="color:#34d27f">working ✓</b>` : v === "missing" || !v ? `<b style="color:var(--mute)">not set</b>` : `<b style="color:#ff5a5f">${esc(v)}</b>`;
  const box = (id, label, ph, how, steps, url, ulabel) => `<div class="field"><label>${label}</label><div class="paste-row"><input class="in" id="${id}" type="password" autocomplete="off" placeholder="${ph}"><button class="chip" type="button" data-paste="${id}">Paste</button></div><div class="note" style="text-align:left;margin-top:4px">${how}</div>${steps ? guide(steps, url, ulabel) : ""}</div>`;
  openSheet(`<h3>Price & cert keys</h3>
    <p style="color:var(--mute);margin:0 0 6px">Paste each key into its box and tap Save. Leave a box empty to keep what is there. Keys stay on this PC.</p>
    <div class="sec-t">PriceCharting (sold prices) · ${st(p.pricecharting)}</div>
    ${box("kPc", "API token", "40-character token", "One key covers Pokémon, Magic, Yu-Gi-Oh, One Piece, games, coins, comics, Funko <b>and sports cards</b>.", [
      "Tap <b>Open PriceCharting</b> below and sign in (or make a free account).",
      "Pick the <b>Legendary</b> plan ($49/month). Only Legendary includes the API key.",
      "Go to <b>My Account → Subscriptions</b> and tap <b>API/Download</b>.",
      "Under <b>Your API authentication token</b>, copy the long code. <b>Don't</b> tap Generate New API Token: that breaks the old key.",
      "Come back here, tap <b>Paste</b>, then <b>Save and test</b> at the bottom. It should say <b>working ✓</b>."], "https://www.pricecharting.com/pricecharting-pro", "Open PriceCharting")}
    <div class="sec-t">SportsCardsPro (sports card prices)</div>
    ${box("kSc", "API token", "40-character token", "Leave this empty if you have PriceCharting Legendary: that key already works for sports cards.")}
    <div class="sec-t">eBay (live + sold listings) · ${st(p.ebay)}</div>
    ${box("kEi", "App ID (Client ID)", "YourName-AppName-PRD-xxxxxxxx-xxxxxxxx", "For live eBay listings.", ["Tap <b>Open eBay Developers</b> below and sign in with your eBay account (join the free developer program if asked).", "Open <b>Application Keys</b> and create a keyset under <b>Production</b>.", "Copy the <b>App ID (Client ID)</b> into this box and the <b>Cert ID (Client Secret)</b> into the next box.", "Tap <b>Save and test</b>."], "https://developer.ebay.com/my/keys", "Open eBay Developers")}
    ${box("kEs", "Cert ID (Client Secret)", "PRD-xxxxxxxxxxxx-xxxx-xxxx-xxxx-xxxx", "Same page, Production column → Cert ID")}
    <div class="sec-t">PSA (cert check + pop) · ${st(p.psa)}</div>
    ${box("kPs", "Access token", "long token", "Free: checks PSA certs and pop counts.", ["Tap <b>Open PSA</b> below and sign in with your PSA account.", "The page shows your <b>access token</b>. Copy all of it.", "Come back here, tap <b>Paste</b>, then <b>Save and test</b>."], "https://www.psacard.com/publicapi", "Open PSA")}
    <div class="sec-t">PCGS (coin cert check + pop)</div>
    ${box("kPg", "Access token", "long token", "Free: checks PCGS coin certs, pop and price guide.", ["Tap <b>Open PCGS</b> below and sign in with your PCGS account (free to make).", "Open <b>Public API</b> and request a token.", "Copy the whole token, come back, tap <b>Paste</b>, then <b>Save and test</b>."], "https://www.pcgs.com/publicapi", "Open PCGS")}
    <div class="sec-t">Pokémon TCG (card list + prices)</div>
    <div class="sec-t">Resend (sign-in emails for customers)</div>
    ${box("kRs", "API key", "re_xxxxxxxx", "Sends the sign-in emails to customers.", ["Tap <b>Open Resend</b> below and sign in.", "Tap <b>Create API key</b>, pick <b>Sending access</b>, and create it.", "Copy the key (it starts with re_). It only shows once.", "Come back here, tap <b>Paste</b>, then <b>Save and test</b>."], "https://resend.com/api-keys", "Open Resend")}
    <button class="btn" id="kGo">Save and test</button>`, (r) => {
    $("#kGo", r).onclick = async (e) => { const b = e.target; b.disabled = true; b.textContent = "Testing…";
      try { const x = await be.setKeys({ PRICECHARTING_TOKEN: $("#kPc", r).value, EBAY_CLIENT_ID: $("#kEi", r).value, EBAY_CLIENT_SECRET: $("#kEs", r).value, PSA_API_TOKEN: $("#kPs", r).value, RESEND_API_KEY: $("#kRs", r).value, SPORTSCARDSPRO_TOKEN: $("#kSc", r).value, PCGS_API_TOKEN: $("#kPg", r).value });
        toast(`PriceCharting: ${x.pricecharting} · eBay: ${x.ebay} · PSA: ${x.psa}`, 9000); closeSheet(); drawMore(); }
      catch (er) { toast(er.message, 7000); b.disabled = false; b.textContent = "Save and test"; } };
    wirePaste(r);
  });
}
// How much of this month's AI allowance is used. Users see a percentage, never what a read costs.
async function aiUse(st) {
  if (be.scansLeft) return allowance(st, { left: await be.scansLeft(st.id).catch(() => null) });
  return allowance(st, { used: await be.usage(st.id).then((u) => u.reads ?? u.snaps, () => null) });
}
const useBar = (u) => (u.pct == null ? "" : `<div class="usebar${u.pct >= 90 ? " hot" : ""}"><i style="width:${u.pct}%"></i></div>`);
// One price for the whole box: price + shipping + tax, split evenly over everything in it.
// Is this exact cert for sale somewhere? Opens the searches in the person's browser.
function huntSheet(i) {
  openSheet(`<h3>Find this cert online</h3><p class="sub">${esc(i.title || "")} · ${esc(i.grader || "")} ${esc(i.cert)}</p>
    <div class="group">${certHunt(i.cert, i.grader).map(([l, u]) => `<a class="li" href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}<span class="r">↗</span></a>`).join("")}</div>
    <div class="note" style="text-align:left">Finds listings where the cert number is typed out. If it only shows in the photo, it won't come up. A match only means the number appears there. It can be an old listing or a typo.</div>`);
}
function splitSheet(i) {
  const list = sameOrder(items, i), had = list.filter((x) => Number(x.cost) > 0).length;
  openSheet(`<h3>Split box cost</h3><p class="lead">${esc(orderOf(i))} · ${fmtN(list.length)} items</p>
    <form id="spF">${[["spP", "Price"], ["spS", "Shipping"], ["spT", "Tax"]].map(([id, l]) => `<div class="field"><label>${l}</label><input class="in num" id="${id}" inputmode="decimal" placeholder="$"></div>`).join("")}
    <p class="note" id="spN" style="text-align:left">&nbsp;</p><button class="btn" id="spGo" disabled>Split it</button></form>`, (r) => {
    const calc = () => { const t = ["#spP", "#spS", "#spT"].reduce((a, k) => a + dollars($(k, r).value), 0), out = dollars($("#spP", r).value) ? splitCost(list, t) : [];
      $("#spN", r).textContent = out.length ? `${money2(t)} total = ${money2(out.at(-1).cost)} each${had ? `. Replaces the cost on ${had} that already ha${had === 1 ? "s" : "ve"} one.` : ""}` : "\u00a0";
      $("#spGo", r).disabled = !out.length; return out; };
    $("#spF", r).oninput = calc;
    $("#spF", r).onsubmit = async (e) => { e.preventDefault(); const out = calc(), b = $("#spGo", r); if (!out.length) return; b.disabled = true;
      try { let n = 0; for (const x of out) { await be.updateItem(x.id, { cost: x.cost }); b.textContent = `${++n} of ${out.length}`; } closeSheet(); toast(`Cost set on ${out.length} items`); }
      catch (err) { toast(err.message, 6000); b.disabled = false; b.textContent = "Split it"; }
      await refresh(); };
  });
}
// PC only: sign in to your online account and copy this PC's items, orders and photos to it.
async function accountSheet(preset = "") {
  const mk = be.market, st = stores.find((s) => s.id === storeId);
  let email = await mk.email().catch(() => "");
  openSheet(`<h3>My online account</h3><div id="acB"></div>`, (r) => {
    const box = $("#acB", r);
    const signIn = () => {
      box.innerHTML = `<p class="lead">Sign in once and your stuff copies to your account.</p>
        <form id="acF"><div class="field"><label>Email</label><input class="in" id="acE" type="email" autocomplete="email" value="${esc(preset)}"></div>
        <div class="field" id="acCw" hidden><label>Code from the email</label><input class="in num" id="acC" inputmode="numeric" autocomplete="one-time-code" maxlength="8"></div>
        <button class="btn" id="acGo">Email me a code</button></form>`;
      let sent = false;
      $("#acF", r).onsubmit = async (e) => { e.preventDefault(); const b = $("#acGo", r), em = $("#acE", r).value.trim(); if (!em) return; b.disabled = true;
        try {
          if (!sent) { await mk.signIn(em); sent = true; $("#acCw", r).hidden = false; b.textContent = "Sign in and copy my stuff"; $("#acC", r).focus(); }
          else { await mk.verify(em, $("#acC", r).value.trim()); email = em; return copy(); }
        } catch (err) { toast(err.message, 6000); }
        b.disabled = false; };
    };
    const ready = (msg = "") => {
      box.innerHTML = `<p class="lead">Signed in as <b>${esc(email)}</b></p>${msg}<button class="btn" id="acCopy">${msg ? "Copy again" : "Copy my stuff to my account"}</button><button class="btn sec small" id="acOut">Sign out</button>`;
      $("#acCopy", r).onclick = copy; $("#acOut", r).onclick = async () => { await mk.signOut(); preset = email; email = ""; signIn(); };
    };
    const copy = async () => {
      box.innerHTML = `<p id="acS">Starting…</p><p class="note">Keep this page open. Your PC copy doesn't change.</p>`;
      const say = (t) => { const s = $("#acS", r); if (s) s.textContent = t; };
      try {
        const db = await mk.client(), [its, orders] = await Promise.all([be.items(storeId), be.orders ? be.orders().catch(() => []) : []]);
        const x = await copyToAccount(db, { store: st, orders, items: its }, { onStep: say,
          getPhoto: async (p) => { const f = await fetch("/api/photo/" + p); return f.ok ? shrink(await f.blob(), 1600, 0.82) : null; } });
        // Market name from the store name ("Vault Decks" → vaultdecks), only if there isn't one yet.
        let name = "", nameErr = ""; try { const p = await mk.profile(); name = p?.handle || (await mk.saveProfile({ handle: st.name.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20), display_name: st.name })).handle; } catch (e) { nameErr = e.message; }
        ready(`<div class="group"><div class="li">Items copied<span class="r">${fmtN(x.items)}${x.same ? ` · ${fmtN(x.same)} already there` : ""}</span></div><div class="li">Photos copied<span class="r">${fmtN(x.photos)}</span></div>
          ${name ? `<div class="li">Username<span class="r">@${esc(name)}</span></div>` : `<div class="li">Username not set<span class="r">${esc(nameErr)}</span></div>`}${x.edited ? `<div class="li">Edited online, left alone<span class="r">${x.edited}</span></div>` : ""}${x.photosMissing ? `<div class="li">Photos not found<span class="r">${x.photosMissing}</span></div>` : ""}${x.held ? `<div class="li">Held for others, not copied<span class="r">${x.held}</span></div>` : ""}</div>`);
      } catch (e) { ready(`<p class="note err">Stopped: ${esc(e.message)}. Nothing is lost, tap to pick up where it left off.</p>`); }
    };
    email ? ready() : signIn();
  });
}
async function drawMore() {
  const st = stores.find((s) => s.id === storeId) || {};
  const use = await aiUse(st);
  const ships = st.ship_names || [];
  const li = (icn, color, label, right, id = "") => `<button class="li" ${id ? `id="${id}"` : ""}><span class="ic" style="background:${color}22;color:${color}">${ic(icn)}</span>${label}<span class="r">${right}</span></button>`;
  const sys = be.local ? await be.status().catch(() => null) : null;
  const review = be.priceReview ? await be.priceReview(storeId).catch(() => []) : [];
  const newCustom = be.customOrders ? (await be.customOrders().catch(() => [])).filter((o) => o.status === "new").length : 0;
  const openF = new Set($$("#moreBox details[open]").map((x) => x.id)), fold = (id, name, hint, body) => `<details class="more setf" id="${id}"${openF.has(id) ? " open" : ""}><summary>${name} <span>${hint}</span></summary>${body}</details>`, pcOpen = openF.has("pcFold");
  $("#moreBox").innerHTML = `
    <div class="group">
      ${li("bolt", "#f0c35a", "Plan", esc((st.plan || "trial").replace(/_/g, " ")) + " ›", "mPlan")}
      <div class="li usage"><span class="ic" style="background:#34d27f22;color:#34d27f">${ic("chart")}</span>AI this month<span class="r">${use.text}</span>${useBar(use)}</div>
      ${be.local ? "" : `<button class="li" id="mDbl" role="switch" aria-checked="${st.settings?.double_check === true}"><span class="ic" style="background:#a98bff22;color:#a98bff">${ic("spark")}</span><span class="lsub">Double-check tricky photos<small>A stronger AI looks again. Uses 2x scans when it does.</small></span><i class="tog"></i></button>`}
      ${review?.length ? li("tag", "#f0c35a", "Prices to check", review.length + " ›", "mReview") : ""}
      ${be.customOrders && !isCollector() ? li("tag", "#a98bff", "Custom orders", (newCustom ? newCustom + " new" : "") + " ›", "mCustom") : ""}
    </div>
    ${fold("stFold", isCollector() ? "Collection" : "Store", isCollector() ? "name, order emails" : "name, SKUs, order emails", `<div class="group">
      ${li("store", "#f0c35a", esc(st.name || ""), "Rename ›", "mName")}
      ${isCollector() ? "" : li("tag", "#a98bff", "SKU prefix", esc(st.sku_prefix || "VI") + " ›", "mSku")}
      ${isCollector() ? "" : li("truck", "#5aa9ff", "Names on packages", (ships.length || "Add") + " ›", "mShips")}
      ${li("mail", "#a98bff", "Order emails", "›", "mWn")}
      ${be.local ? li("shield", "#34d27f", "My online account", "›", "mAcct") : ""}
    </div>`)}
    ${fold("lkFold", "Look", "colors", `<div class="themes">${[["midnight", "Midnight", "#a78bfa"], ["street", "Street", "#ff3b4f"], ["ice", "Ice", "#38bdf8"], ["gold", "Gold", "#f0c35a"]].map(([k, l, c]) => `<button data-theme="${k}" class="${(localStorage.getItem("vi_theme") || "midnight") === k ? "on" : ""}"><i style="background:${c}"></i>${l}</button>`).join("")}</div>`)}
    ${fold("acFold", "Account", "privacy, sign out", `<div class="group">
      ${li("shield", "#34d27f", "AI photo reading", "›", "mAi")}
      ${li("doc", "#8d95a8", "Privacy policy", "›", "mPriv")}
      ${li("doc", "#8d95a8", "Terms of use", "›", "mTerms")}
      ${li("mail", "#8d95a8", "Help & support", "›", "mHelp")}
      ${li("out", "#8d95a8", "Sign out", "", "mOut")}
      ${li("trash", "#ff5a5f", "Delete account", "", "mDel")}
    </div>`)}
    ${sys ? `<details class="more setf" id="pcFold"${pcOpen ? " open" : ""}><summary>This PC <span>keys, price lists, sync</span></summary><div class="group">
      ${li("shield", sys.key ? "#34d27f" : "#ff5a5f", "Claude key", sys.key ? "On" : "Not set")}
      ${li("tag", sys.prices?.pricecharting === "ok" || sys.prices?.ebay === "ok" ? "#34d27f" : "#ff5a5f", "Price & cert keys", priceTxt(sys.prices) + " ›", "mKeys")}
      ${sys.priceList && (sys.priceList.products || Object.keys(sys.priceList.failed || {}).length) ? li("tag", "#3ecf8e", "Price list", (() => { const pl = sys.priceList, bad = Object.keys(pl.failed || {});
        return `${pl.products ? esc(niceDay(pl.day)) : "loading…"}${bad.length ? ` · <span style="color:#f5b84a">${bad.map((n) => esc(n.replace(/-/g, " ").replace(/s$/, ""))).join(", ")} failing</span>` : ""}`; })()) : ""}
      ${li("chart", "#5aa9ff", "Sync old app", sys.sync?.last ? `${new Date(sys.sync.last).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} ›` : "›", "mSync")}
    </div></details>` : ""}
    ${be.demo ? `<button class="btn sec small" id="mReset" style="margin-top:18px">Reset demo data</button>` : ""}`;
  $("#mKeys") && ($("#mKeys").onclick = () => keysSheet(sys.prices || {}));
  $("#mReview") && ($("#mReview").onclick = async () => reviewSheet(await be.priceReview(storeId)));
  // Link straight to the key screen: http://localhost:5333/#keys
  if (location.hash === "#keys" && $("#mKeys")) { history.replaceState(null, "", location.pathname + location.search); keysSheet(sys.prices || {}); }
  $("#mCustom") && ($("#mCustom").onclick = async () => {
    const list = await be.customOrders();
    openSheet(`<h3>Custom order requests</h3>${list.length ? list.map((o) => `<div class="shiprow"><div class="m"><b>${esc(o.type)} · ${esc(o.theme)} · qty ${o.qty}</b>
      <div>${esc(o.description)}</div><div>${esc(o.name)} · <a href="mailto:${esc(o.email)}">${esc(o.email)}</a> · ${ago(o.created_at)}</div></div>
      <button class="chip" data-done="${o.id}">${o.status === "new" ? "Mark quoted" : esc(o.status)}</button></div>`).join("") : `<p class="lead">No requests yet.</p>`}`, (el) => {
      el.querySelectorAll("[data-done]").forEach((b) => (b.onclick = async () => { await be.updateCustomOrder(b.dataset.done, { status: "quoted" }); b.textContent = "quoted"; }));
    }, { onClose: () => drawMore() });
  });  $("#mName").onclick = async () => { const v = prompt("Store name", st.name); if (!v) return; await be.updateStore(st.id, { name: v.trim() }); stores = await be.stores(); boot(); };
  $("#mSku") && ($("#mSku").onclick = async () => { const v = prompt("SKU prefix (letters/numbers, up to 6)", st.sku_prefix || "VI"); if (!v) return; if (!/^[A-Z0-9]{1,6}$/.test(v.toUpperCase())) return toast("Up to 6 letters/numbers"); await be.updateStore(st.id, { sku_prefix: v.toUpperCase() }); stores = await be.stores(); drawMore(); });
  const shipSheet = () => { const names = stores.find((x) => x.id === storeId)?.ship_names || [];
    const saveNames = async (next) => { await be.updateStore(st.id, { ship_names: next }); stores = await be.stores(); drawMore(); shipSheet(); };
    openSheet(`<h3>Names on packages</h3><p class="lead">The name on the label tells the app where you bought it.</p>
      ${names.length ? `<div class="group">${names.map((n, k) => `<div class="li">${esc(n.name)}<span class="r">${esc(SRC[n.platform] || n.platform)} <button class="chip wsm" data-rm="${k}" aria-label="Remove ${esc(n.name)}">✕</button></span></div>`).join("")}</div>` : ""}
      <div class="field"><label>Name on the label</label><input class="in" id="snN" placeholder="Vintage Vault Supply"></div>
      <div class="field"><label>Bought on</label><select class="in" id="snP">${SOURCES.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></div>
      <button class="btn" id="snGo">Add</button>`, (r) => {
      $$("[data-rm]", r).forEach((b) => (b.onclick = () => { const k = +b.dataset.rm; if (confirm(`Remove "${names[k].name}"?`)) saveNames(names.filter((_, j) => j !== k)); }));
      $("#snGo", r).onclick = () => { const name = $("#snN").value.trim(); if (name) saveNames([...names, { name, platform: $("#snP").value }]); };
    });
  };
  $("#mShips") && ($("#mShips").onclick = shipSheet);
  $$("[data-theme]").forEach((b) => (b.onclick = () => { localStorage.setItem("vi_theme", b.dataset.theme); document.documentElement.dataset.theme = b.dataset.theme; $$("[data-theme]").forEach((x) => x.classList.toggle("on", x === b)); }));
  $("#mWn").onclick = () => (be.tracker ? mailSheet() : openSheet(`<h3>Email: orders & packages</h3><p style="color:var(--mute)">Coming to the hosted app soon.</p>`));
  $("#mDbl") && ($("#mDbl").onclick = async (e) => {
    const b = e.currentTarget, on = b.getAttribute("aria-checked") !== "true"; b.disabled = true; b.setAttribute("aria-checked", on);
    try { const cur = (await be.stores()).find((s) => s.id === st.id); await be.updateStore(st.id, { settings: { ...(cur?.settings || {}), double_check: on } }); stores = await be.stores(); toast(on ? "Double-check on" : "Double-check off"); }
    catch { b.setAttribute("aria-checked", !on); toast("Couldn't save. Check your connection, or ask the store owner."); }
    b.disabled = false;
  });
  $("#mPlan").onclick = () => openSheet(`<h3>Plans</h3>
    <div class="note" id="planNow" style="text-align:left;margin-top:0"></div>
    ${(isCollector() ? [["Free", "$0", "unlimited slab checks · collection tracking · AI scans on paid plans"], ["Collector", "$9.99/mo", "150 scans · unlimited slab checks · stolen-list check"], ["Collector Plus", "$19.99/mo", "300 scans · price tracking"], ["Collector Max", "$39.99/mo", "650 scans · everything for collectors"]] : [["Seller", "$29.99/mo", "500 scans · intake · inventory + profit · SKUs · order emails"], ["Streamer", "$49.99/mo", "800 scans · Hey Vault desktop scanner · OBS live overlay · shows · Wheel Builder"], ["Shop", "$149.99/mo", "2,500 scans · Hey Vault Pro (several cams) · 5 team logins · deep reads first · consignment · multi-location"], ["Enterprise", "from $299/mo", "Big breakers and card shops · custom limits · API"]]).map(([n, p, d]) => `<div class="showcard"><div class="h"><b>${n}</b><b style="color:var(--gold)">${p}</b></div><div style="color:var(--mute);font-size:13px;margin-top:6px">${d}</div></div>`).join("")}
    <p class="note">${cfg.IAP ? "Plans are bought with Apple in-app purchase and renew monthly. Cancel any time in iPhone Settings." : "Free beta: paid plans aren't on sale yet. Everyone gets the trial scans below; we'll tell you before anything costs money."}</p>`, async (r) => {
    const n = $("#planNow", r); if (!n) return;
    const u = await aiUse(st);
    n.innerHTML = `Your plan: <b>${esc((st.plan || "trial").replace(/_/g, " "))}</b> · AI this month: <b class="num">${u.text}</b>${useBar(u)}<small style="color:var(--mute)">One scan covers up to 3 photos. Double-checked photos use 2x.</small>`;
  });
  $("#mAi").onclick = async () => {
    const ok = await be.hasConsent();
    openSheet(`<h3>AI photo reading</h3><p style="color:var(--mute)">Vault Reader is powered by Anthropic's Claude, a third-party AI service. Photos you snap are sent to it through our servers to identify items and read labels.</p>
      <p style="margin:6px 0 12px"><b style="color:${ok ? "#34d27f" : "var(--gold)"}">${ok ? "On: you've agreed. Tap Read on any snap." : "Not agreed yet."}</b></p>
      ${ok ? "" : `<button class="btn" id="aiYes">I agree, read my photos</button>`}<button class="btn sec small" id="aiDone">${ok ? "Done" : "Not now"}</button>
      <p class="note">To withdraw, delete your account or contact support.</p>`, (r) => {
      $("#aiYes", r)?.addEventListener("click", async () => { await be.giveConsent(); closeSheet(); toast("AI reading on"); });
      $("#aiDone", r).onclick = closeSheet;
    });
  };
  $("#mAcct") && ($("#mAcct").onclick = () => accountSheet());
  $("#mPriv").onclick = () => window.open("privacy.html", "_blank");
  $("#mTerms").onclick = () => window.open("terms.html", "_blank"); $("#mHelp").onclick = () => window.open("support.html", "_blank");
  $("#mOut").onclick = () => be.signOut();
  $("#mDel").onclick = async () => {
    if (!confirm("Delete your account? This removes your sign-in. Stores you own and their photos are deleted too. This can't be undone.")) return;
    try { await be.deleteAccount(); } catch (e) { toast(e.message); }
  };
  $("#mSync")?.addEventListener("click", async () => { const r = await be.syncLive(); toast(r.ok ? `Synced: ${r.added} new, ${r.changed} updated` : "Live vault not found"); await refresh(); drawMore(); });
  $("#mReset")?.addEventListener("click", () => { if (confirm("Reset all demo data?")) be.resetDemo(); });
}

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
// On the PC (http://localhost) no offline cache: drop any old one so the newest code always loads.
else if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistrations().then(async (rs) => { if (!rs.length) return; for (const r of rs) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); location.reload(); });
boot().catch((e) => { document.body.innerHTML = `<div class="gate"><h1>Couldn't start</h1><p>${esc(e.message)}</p></div>`; });

// Pick up new versions by itself: when the app comes back into view (or every 2 min) and the shell version changed, reload
// unless a sheet is open or something is being typed.
{
  const ver = async () => { try { return (await (await fetch("sw.js", { cache: "no-store" })).text()).match(/vi-shell-v\d+/)?.[0]; } catch { return null; } };
  let mine = null; ver().then((v) => (mine = v));
  const check = async () => {
    if (document.hidden || !mine) return;
    const v = await ver(); if (!v || v === mine) return;
    const busy = document.querySelector("#sheet.on, #scanRoot .scan") || ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
    if (busy) return; location.reload();
  };
  document.addEventListener("visibilitychange", check); addEventListener("focus", check); setInterval(check, 120000);
}
