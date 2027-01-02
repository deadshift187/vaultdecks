import { makeBackend, createSnap as snapInfo, CONSENT_VERSION } from "./data.js";
import { ic, paintIcons } from "./icons.js";
import { outbox, batches } from "./outbox.js";
import { canLiveScan, openScanner } from "./scan.js";
import { openSlabCheck } from "./slabcheck.js";
import { certHunt } from "./certhunt.js";
import { openCam, wireSwitch } from "./cams.js";
import { drawShop } from "./shop.js";
import * as W from "./wheel.js";
import { wheelTalk, wheelAdd, isWheelTalk, outPool, keepers } from "./wheeltalk.js";
import { noWheelPrice, wheelMatch, forSetup, forBoard, forPulls, byBuyer, packLines } from "./stage.js";
import { answer as askAnswer, tryFor as askTry, invSearch } from "./ask.js";
import { allowance } from "./allowance.js";
import { copyToAccount } from "./tocloud.js";
import { orderOf, sameOrder, splitCost, dollars } from "./ordersplit.js";
import { shareMatches, planShared, sharedPatches, shares, sequential, markSets, englishTitle, setWord, nextTo } from "./sharedorder.js";
import { picFor, probePics } from "./explorepics.js";
import { priceConfidence } from "./confidence.js";
import { searchQ } from "./searchq.js";
import { planMerge, planUnmerge } from "./merge.js";
import * as IL from "./importlist.js";
import { centerSheet } from "./centering.js";
import { afterSave } from "./aftersave.js";
import { nextUp, pace } from "./runorder.js";
import { stacksFor, cleanStacks, pagesFor, sheetHtml, labelHtml } from "./numbers.js";
import { tradeMath, settleTrade } from "./trade.js";
import { saleQueue, sendSales, withWaiting, netDown, inTime } from "./saleq.js";
import { ownedBy } from "./explorematch.js";
import { needsCert, certProblem, dupeKey, findDupes } from "./checkrules.js";
import { drawMarket, listOnMarket, marketNews } from "./market.js";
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
const SRC = { ...Object.fromEntries(SOURCES), trade: "Trade" };
// "2026-12-20" -> "Dec 20" for text people read.
const niceDay = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || "")); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : String(d || ""); };
const SELL_ON = [["whatnot", "Whatnot"], ["ebay", "eBay"], ["tiktok", "TikTok Shop"], ["mercari", "Mercari"], ["facebook", "Facebook"], ["instagram", "Instagram"], ["card_show", "Card show"], ["in_store", "In store"], ["market", "Vault Market"], ["trade", "Trade"], ["other", "Other"]];
const STATUS = [["in_hand", "In hand"], ["in_transit", "On the way"], ["listed", "Listed"], ["sold", "Sold"], ["all", "All"]];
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
const money = (v, d = v && Math.abs(v) < 10 && Number(v) % 1 ? 2 : 0) => (v == null || v === "" || isNaN(v) ? "—" : (v < 0 ? "-$" : "$") + Math.abs(Number(v)).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }));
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
// Keep the phone from going to sleep mid-show, for as long as that sheet is the one open.
let awake = false, wakeLock = null;
function stayAwake() { awake = true; if (!document.hidden) navigator.wakeLock?.request("screen").then((l) => { if (!awake || wakeLock) l.release(); else { wakeLock = l; l.onrelease = () => { wakeLock = null; }; } }, () => {}); }
function letSleep() { awake = false; wakeLock?.release().catch(() => {}); }
document.addEventListener("visibilitychange", () => { if (awake && !document.hidden) stayAwake(); });
// A label sitting right above its box belongs to it: tapping it lands in the box, and screen readers say it.
let fieldN = 0;
function nameFields(r) { for (const l of $$("label:not([for])", r)) { const f = l.nextElementSibling; if (!l.querySelector("input,select,textarea") && f?.matches("input,select,textarea")) l.htmlFor = f.id ||= "fld" + ++fieldN; }
  // Camera tiles and boxes with only a word beside them: say that word out loud too (VoiceOver, TalkBack).
  for (const f of $$("input:not([type=hidden]),select,textarea", r)) { if (f.labels?.length && f.type !== "file" || f.getAttribute("aria-label") && !f.dataset.said || f.title || f.placeholder) continue;
    const t = f.type === "file" ? (f.closest(".tile") ? [f.parentElement.classList.contains("has") ? "Retake photo" : "Take a photo", ...$$(":scope > b, :scope > small", f.closest(".tile")).map((x) => x.textContent)].join(", ") : (f.closest("label")?.title || f.closest("label")?.textContent || "Choose a photo").trim()) : f.previousElementSibling?.matches("span,b,small") ? f.previousElementSibling.textContent.trim() : "";
    if (t && f.getAttribute("aria-label") !== t) { f.setAttribute("aria-label", t); f.dataset.said = 1; } } }
let nameT; new MutationObserver(() => { clearTimeout(nameT); nameT = setTimeout(() => nameFields(document.body), 200); }).observe(document.body, { childList: true, subtree: true });
// A pop-up takes the keyboard and the screen reader with it, and hands them back to where you were when it closes.
let sheetFrom = null; new MutationObserver(() => { const on = $("#sheet").classList.contains("on"); for (const el of $$("#app > main, #app > nav, #app > .top")) if (el.inert !== on) el.inert = on;
  if (!on && sheetFrom) { const f = sheetFrom; sheetFrom = null; if (f.isConnected && (document.activeElement === document.body || $("#sheet").contains(document.activeElement))) f.focus({ preventScroll: true }); } }).observe($("#sheet"), { attributes: true, attributeFilter: ["class"] });
function openSheet(html, onMount, opts) {
  const gone = sheetGone; sheetGone = null; gone?.();   // the old screen is replaced: let it tidy up
  sheetOnClose = opts?.onClose || null; sheetGone = opts?.onGone || null; letSleep();
  $("#sheetBody").innerHTML = html; paintIcons($("#sheet"));
  if (!$("#sheet").classList.contains("on")) sheetFrom = document.activeElement === document.body ? null : document.activeElement;
  $("#scrim").classList.add("on"); $("#sheet").classList.add("on"); $("#sheet").scrollTop = 0;
  if (!history.state?.vdSheet) history.pushState({ vdSheet: 1 }, "");   // phone back button / swipe-back closes the sheet
  onMount?.($("#sheetBody")); nameFields($("#sheetBody")); if (!$("#sheet").contains(document.activeElement)) $("#sheet").focus({ preventScroll: true });
}
// ---------------------------------------------------------------- Ask: plain questions about the collection, answered on the phone (no AI)
const askLog = [];
// Tap the mic, say one sentence, and it is sent when you stop talking. The phone or browser does the listening (same as voice control).
let hearing = null;
function hearOnce(btn, inp, onText) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { btn.onclick = () => { inp.focus(); toast("Tap the mic on your keyboard and talk"); }; return; }
  btn.onclick = () => {
    if (hearing) { hearing.stop(); return; }
    const rec = hearing = new SR(); let said = "", err = "";
    rec.lang = "en-US"; rec.interimResults = true; rec.continuous = false;
    const off = () => { hearing = null; btn.classList.remove("on"); btn.setAttribute("aria-label", "Talk"); inp.placeholder = inp.dataset.ph; };
    rec.onresult = (e) => { said = [...e.results].map((x) => x[0].transcript).join(" ").trim(); inp.value = said; };
    rec.onerror = (e) => { err = e.error; };
    rec.onend = () => { off(); if (!inp.isConnected) return;
      if (said) { inp.value = ""; return onText(said); }
      if (/not-allowed|service/.test(err)) toast("The mic is blocked. Allow it for this app, or use your keyboard's mic.", 5000); else if (err !== "aborted") toast("Didn't hear anything. Tap the mic and try again."); };
    inp.dataset.ph ||= inp.placeholder; inp.value = ""; inp.placeholder = "Listening…"; btn.classList.add("on"); btn.setAttribute("aria-label", "Stop");
    try { rec.start(); } catch { off(); toast("The mic didn't start. Try again."); }
  };
}
const wheelUndo = [];   // wheels before each spoken change, newest last
const wheelSet = (next) => { wheelUndo.push(JSON.stringify(wheel)); if (wheelUndo.length > 20) wheelUndo.shift(); wheel = next; wheelSave(); if (!$("#wheelBox").hidden) drawWheel(); };
function openAsk(opts = {}) {
  let wheelOn = !!opts.wheel;   // talking about the wheel: short follow-ups ("add my charizards", "make it 250 spots") go to it
  const ctx = () => ({ items, shows, wheel: wheelLoad() });
  const row = (i) => `<button class="cur" data-id="${i.id}"><span>${esc(i.title || "Untitled")}${i.market > 0 ? ` <b class="num ${valC(i.market, i.cost)}">${money(i.market)}</b>` : ""}</span><small>${esc([i.set_name, i.grader && `${i.grader} ${i.grade ?? ""}`, i.status !== "in_hand" ? i.status.replace("_", " ") : ""].filter(Boolean).join(" · "))}</small></button>`;
  // R258: example questions in a "Try: ..." answer are tap-to-ask chips.
  const exT = (s) => /Try: /.test(s) ? esc(s).replace(/&quot;(.{2,60}?)&quot;/g, (_, x) => `<button type="button" class="askex" data-ex="${x}">${x}</button>`).replace(/<\/button>, (?=<button)/g, "</button>").replace(/<\/button>\. Say /, "</button><br>Say ") : esc(s);
  const draw = (r) => {
    if (!$("#askLog", r)) return;   // Ask was closed or replaced (e.g. after a Move finished saving)
    $("#askLog", r).innerHTML = askLog.map((m, k) => m.me ? `<div class="askme">${esc(m.text)}</div>`
      : `<div class="askbot">${exT(m.text)}${m.list?.length ? `<div class="asklist">${m.list.slice(0, m.all ? m.list.length : 40).map(row).join("")}</div>${!m.all && m.list.length > 40 ? `<button class="chip wsm" data-more="${k}" style="margin-top:6px">Show all ${fmtN(m.list.length)} (${fmtN(m.list.length - 40)} more)</button>` : ""}` : ""}${m.action && !m.done ? `<button class="btn small" data-act="${k}">${esc(m.action.label)}</button>` : m.done ? `<div class="sub">✓ ${esc(m.done)}</div>` : ""}${m.done ? "" : m.choose ? `<div class="asklist">${m.choose.ids.map((id) => items.find((i) => i.id === id)).filter(Boolean).map((i) => row(i).replace("data-id=", `data-ch="${k}" data-pick=`)).join("")}</div>` : m.unhold ? `<button class="btn small" data-un="${k}">Use ${m.unhold.ids.length > 1 ? `those ${m.unhold.ids.length}` : "it"} in the wheel</button>` : ""}${m.whl && k === askLog.length - 1 ? `<div class="askwh"><button class="chip" data-wh="see">See the wheel</button>${m.changed && wheelUndo.length ? `<button class="chip" data-wh="undo">Undo</button>` : ""}<button class="chip" data-wh="commit">Name and commit</button></div>` : ""}</div>`).join("")
      || `<div class="askbot">${wheelOn ? `Tell me what you want, like <button type="button" class="askex" data-ex="100 spots at $20 with 10 PSA 9s">100 spots at $20 with 10 PSA 9s</button> or <button type="button" class="askex" data-ex="Ads are $250 and the rest is raw cards at 10 cents">Ads are $250 and the rest is raw cards at 10 cents</button>` : exT(askTry(""))}</div>`;
    $$("#askLog [data-ex]", r).forEach((b) => (b.onclick = () => { $("#askQ", r).value = b.dataset.ex; $("#askF", r).requestSubmit(); }));   // ask() lives in the sheet callback
    $$("#askLog .cur[data-id]", r).forEach((b) => (b.onclick = () => itemSheet(b.dataset.id)));
    // "Which one?" and "use it anyway": the item goes in; one that was on hold is moved to the wheel pile first.
    const putIn = async (m, ids, c, hold) => { m.done = "Got it";
      try { if (hold) { for (const id of ids) { const i = items.find((x) => x.id === id); if (i) await be.updateItem(id, { attributes: { ...(i.attributes || {}), plan: "wheel" } }); } await refresh(); }
        const a = wheelAdd(ids, c.tier, ctx(), c.off); if (a.wheel) wheelSet(a.wheel); askLog.push({ ...a, whl: true, changed: !!a.wheel }); } catch (e) { m.done = ""; toast("Didn't work: " + e.message, 5000); }
      draw(r); };
    $$("#askLog [data-pick]", r).forEach((b) => (b.onclick = () => { const m = askLog[b.dataset.ch]; if (!m.done) putIn(m, [b.dataset.pick], m.choose, m.choose.hold); }));
    $$("#askLog [data-un]", r).forEach((b) => (b.onclick = () => { b.disabled = true; const m = askLog[b.dataset.un]; if (!m.done) putIn(m, m.unhold.ids, m.unhold, true); }));
    $$("#askLog [data-wh]", r).forEach((b) => (b.onclick = () => { if (b.dataset.wh === "undo") return undo(r); closeSheet(); show("inv"); openWheel(); if (b.dataset.wh === "commit") $("#wCommit").click(); }));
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
  const undo = (r) => { const was = wheelUndo.pop(); if (was) { wheel = JSON.parse(was); wheelSave(); if (!$("#wheelBox").hidden) drawWheel(); } askLog.push({ text: was ? "Undone. The wheel is back how it was." : "Nothing to undo.", whl: true, changed: !!was }); draw(r); };
  openSheet(`<h2 style="margin:0 0 6px">${wheelOn ? "Talk to your wheel" : "Ask your vault"}</h2><div class="asklog" id="askLog"></div>
    <form id="askF" class="askf"><button type="button" class="askmic" id="askMic" aria-label="Talk">${ic("mic")}</button><input id="askQ" placeholder="${wheelOn ? "add my charizards" : "how many PSA 10s?"}" autocomplete="off" enterkeyhint="send"><button class="btn small">${wheelOn ? "Send" : "Ask"}</button></form>
    <div class="askchips">${(wheelOn ? ["What's in it?", "What do I still need?", "What should I charge?", "Make it 250 spots", "Start over"] : null)?.map((s) => `<button class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join("") ?? [...(isCollector() ? [] : ["Build me a wheel"]), "What's it all worth?", "Top 10", "What should I grade?", "Losing money?", "What needs fixing?", "What's in transit?", ...(moversData?.up.length + moversData?.down.length ? ["What moved?"] : [])].map((s) => `<button class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join("")}</div>`, (r) => {
    const ask = (q) => { if (!q.trim()) return;
      if (!isCollector() && (wheelOn || isWheelTalk(q))) {
        if (/^(undo|go back|take that back|never ?mind)( that| it)?[.!]?$/i.test(q.trim())) { askLog.push({ me: true, text: q }); return undo(r); }
        const t = wheelTalk(q, ctx()); if (t) { wheelOn = true; if (t.wheel) wheelSet(t.wheel); askLog.push({ me: true, text: q }, { ...t, whl: true, changed: !!t.wheel }); return draw(r); }
      }
      const a = askAnswer(q, items, new Date(), { collector: isCollector(), movers: moversData }); askLog.push({ me: true, text: q }, a); draw(r);
      // Not in your stuff? On the PC, look it up in today's price lists (free, no AI).
      if (a.lookup && be.exploreSearch) be.exploreSearch(a.lookup).then((found) => { if (!found?.length) return;
        askLog.push({ text: `Not yours yet. Today's price list: ${found.slice(0, 3).map((c) => `${c.name} (${c.set}) ${c.sealed ? "sealed" : "raw"} ${money2(c.loose)}${c.psa10 ? `, PSA 10 ${money(c.psa10)}` : ""}`).join("; ")}.` }); draw(r); }).catch(() => {}); };
    $("#askF", r).onsubmit = (e) => { e.preventDefault(); ask($("#askQ", r).value); $("#askQ", r).value = ""; };
    $$(".askchips .chip", r).forEach((c) => (c.onclick = () => ask(c.dataset.q)));
    hearOnce($("#askMic", r), $("#askQ", r), ask);
    draw(r);
  }, { onClose: () => hearing?.abort() });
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
  openSheet(`<h2 style="margin:0 0 4px">Grade picks</h2><div class="sub">Matching your raw cards to today's price list…</div>`);
  let list; try { list = await be.gradePicks(); } catch (e) { return toast(e.message); }
  let tier = localStorage.getItem("vi_psa_tier") || "bulk", showAll = false;
  const paint = () => {
    const t = PSA_TIERS[tier];
    const rows = list.filter((x) => x.match).flatMap((x) => Array.from({ length: Math.min(x.qty, 5) }, () => ({ ...x, ...gpProfit(x, tier) })))
      .sort((a, b) => (b.n10 ?? -1e9) - (a.n10 ?? -1e9));
    const good = rows.filter((x) => x.verdict === "safe" || x.verdict === "bet"), maybe = rows.filter((x) => x.verdict === "maybe");
    const shown = showAll ? rows : rows.filter((x) => x.verdict !== "no");
    const col = { safe: "var(--yes)", bet: "var(--yes)", maybe: "var(--warn)", no: "var(--dim)" };
    const tag = { safe: "pays even at a 9", bet: "10 bet", maybe: "only if perfect", no: "keep raw" };
    const m = (v) => (v == null ? "–" : (v < 0 ? "−$" : "+$") + Math.abs(v).toFixed(0));
    const batch = tier === "bulk"
      ? (good.length >= t.min ? `<b style="color:var(--yes)">${good.length} strong cards: enough for a Bulk box</b>` : `<b>${good.length} strong${maybe.length ? ` + ${maybe.length} maybe` : ""}</b>: Bulk needs ${t.min}. ${good.length + maybe.length >= t.min ? "Filling it means sending maybes." : "Hold them or send at Value."}.`)
      : `<b>${good.length} strong cards</b> at Value: about ${money(good.length * (t.fee + t.ship))} in fees + shipping.`;
    $("#sheetBody").innerHTML = `<h2 style="margin:0 0 4px">Grade picks</h2>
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
    el.innerHTML = `<button class="chip" id="cuRevBtn" style="margin:0 0 10px;border-color:var(--warn);color:var(--warn)">${l.length} automatic price${l.length === 1 ? "" : "s"} to double-check ›</button>`;
    $("#cuRevBtn").onclick = () => reviewSheet(l); }).catch(() => {});
}
function openCheckup(cu) {
  setTimeout(fillCuReview, 0);
  // Groups you can fix right here with a number: what you paid (total for the row) or what it's worth.
  const quick = { nocost: "paid $", noprice: "worth $" }; let changed = false;
  openSheet(`<h2 style="margin:0 0 4px">Check-up</h2><div class="sub" style="margin-bottom:10px">Free checks on what's in hand. Tap an item to fix it.</div><div id="cuReview"></div>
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
// New Market messages and offers: a count on the Explore tab, checked at most every 90 seconds while the app is open.
let mkNewsAt = 0;
const showNews = (n) => { const b = $("#bMkt"); if (b) { b.textContent = n || ""; b.dataset.n = n || 0; } };
function checkNews() { if (!be.market || be.market.pc || document.hidden || Date.now() - mkNewsAt < 90000) return; mkNewsAt = Date.now(); marketNews(be.market).then(showNews).catch(() => {}); }
const mkCtx = () => ({ mk: be.market, news: showNews, refreshMarket: () => { const b = $("#exploreBox > .xpane"); if (b?.dataset.mode === "market") drawMarket(b, mkCtx()); }, openSheet, closeSheet, toast: (m, ms) => toast(plainErr(m), ms), plain: plainErr, $, $$, picOf, items: () => items, sellFromListing,
  photoBlob: async (i) => { const u = picOf(i); if (!u) return null; const r = await fetch(u); return r.ok ? r.blob() : null; } });
async function drawExplore(quiet = false) {
  const top = $("#exploreTop") || Object.assign(document.createElement("div"), { id: "exploreTop", className: "seg" });
  if (!top.isConnected) $("#exploreBox").before(top);
  let xmode = localStorage.getItem("vi_xmode") || "trend";
  const noTrend = !be.explore; if (noTrend && xmode === "trend") xmode = "market";   // no price list in this build: no empty tab
  if (xmode === "shop" && isCollector()) xmode = noTrend ? "market" : "trend";   // collectors have Shop as its own tab
  top.innerHTML = `${noTrend ? "" : `<button class="${xmode === "trend" ? "on" : ""}" data-x="trend">Trending</button>`}<button class="${xmode === "market" ? "on" : ""}" data-x="market">For sale</button>${isCollector() ? "" : `<button class="${xmode === "shop" ? "on" : ""}" data-x="shop">Shop</button>`}`;
  top.hidden = top.children.length < 2;   // one choice is no choice
  $$("[data-x]", top).forEach((b) => (b.onclick = () => { localStorage.setItem("vi_xmode", b.dataset.x); drawExplore(); }));
  // Each mode draws in its own pane: a slow load can't land on top of the mode you switched to.
  let box = $("#exploreBox > .xpane"); const fresh = box?.dataset.mode !== xmode;
  if (fresh) { box = Object.assign(document.createElement("div"), { className: "xpane" }); box.dataset.mode = xmode; $("#exploreBox").replaceChildren(box); }
  // Market and Shop redraw themselves; the 12s refresh must not wipe a search or a scrolled row.
  if (xmode === "market") return fresh || !quiet ? drawMarket(box, mkCtx()) : undefined;
  if (xmode === "shop") return fresh ? drawShop(box, { openSheet, closeSheet, toast: (m, ms) => toast(plainErr(m), ms), be, shrink }).catch((e) => { box.remove(); toast("Shop didn't load: " + plainErr(e.message)); }) : undefined;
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
      out.innerHTML = found.length ? `<div class="xrow"><span class="xnav"><button data-dir="-1" aria-label="Back">‹</button><button data-dir="1" aria-label="More">›</button></span><h3>Price list</h3><div class="xs">${found.length === 30 ? "Top 30 by sales. Add a set or number to narrow it." : `${found.length} found`}</div><div class="xscroll">${found.map((c, k) => tile(c, k, "a")).join("")}</div></div>` : `<div class="xs" style="margin:6px 0">Nothing matches "${esc(qv)}" in today's lists.</div>`;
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
    const row = (m) => `<button class="cur" data-id="${m.id}"><span>${esc(m.title || "Untitled")} <b class="num" style="color:${m.change > 0 ? "var(--good,var(--yes))" : "var(--bad,var(--no))"}">${m.change > 0 ? "+" : "−"}${money2(Math.abs(m.change))}</b></span><small>${esc([m.sku, m.grade === "Ungraded" ? "raw" : `grade ${m.grade}`, `${money2(m.from)} → ${money2(m.to)} (${m.pct > 0 ? "+" : ""}${m.pct}%)`, m.qty > 1 && `×${m.qty}`].filter(Boolean).join(" · "))}</small></button>`;
    r.innerHTML = `<h2 style="margin:0 0 4px">Movers</h2><div class="sub">${esc(d.since)} → ${esc(d.to)}. Your saved prices don't change.</div>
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
      ${(c.facts || []).map((f, k) => `<div class="xfact">${k ? "" : "<b>Did you know?</b> "}${esc(f)}</div>`).join("")}
      <div class="xfact" style="background:var(--card);border-color:var(--line)">${mine.length ? `✅ You might have this: <b>${esc(mine[0].title)}</b>${mine.length > 1 ? ` and ${mine.length - 1} more` : ""}` : "Not in your vault yet. Keep an eye out in bulk and packs."}</div>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
        ${be.livePush ? `<button class="btn sec small" id="xLive">Show on stream</button>` : ""}
        <a class="btn sec small" href="${esc(c.link)}" target="_blank" rel="noopener">See sales</a>
        <a class="btn sec small" href="https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(searchQ({ title: c.name.replace(/[\[\]]/g, ""), set_name: c.set }))}&LH_Sold=1&LH_Complete=1" target="_blank" rel="noopener">eBay solds</a></div>`;
    if ($("#xLive", r)) $("#xLive", r).onclick = async () => { try { await goLive({ title: c.name, sub: `${c.game_name} · ${c.set}`, img: c.image, price: c.loose,
      ladder: [{ label: "Raw", price: c.loose }, c.psa9 && { label: "PSA 9", price: c.psa9 }, c.psa10 && { label: "PSA 10", price: c.psa10 }].filter(Boolean) }); } catch (e) { toast(e.message); } };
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
        <input class="in" id="plC" placeholder="What they got (card, pack or slab)" style="margin-top:8px">
        <div class="wline" style="margin-top:8px"><span>Value $ (only you see it)</span><input class="in num" id="plV" inputmode="decimal" style="width:80px">
          <label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" id="plH"> Big hit</label></div>
        <button class="btn" id="plGo" style="margin-top:10px">Add to stream</button>
        <div class="sec-t">Recent</div>${rows.slice().reverse().slice(0, 10).map((p) => `<div class="sub" style="padding:5px 0;border-top:1px solid var(--line)">${p.spot ? `#${p.spot} · ` : ""}<b>${esc(p.card || "Base pull")}</b>${p.by ? " · " + esc(p.by) : ""}${p.value != null ? " · " + money2(p.value) : ""}${p.hit ? " · hit" : ""}</div>`).join("") || `<div class="sub">Nothing yet.</div>`}
        ${rows.length ? `<div class="chips" style="margin-top:8px">${be.pullUndo ? `<button class="chip" id="plUn">Undo the last one</button>` : ""}<button class="chip" id="plClr">Clear the list</button></div>` : ""}`;
      if ($("#plUn", r)) $("#plUn", r).onclick = async (e) => { e.target.disabled = true; draw(await be.pullUndo(storeId)); toast("Taken back"); };
      $("#plGo", r).onclick = async (ev) => { const go = ev.currentTarget; if (go.disabled) return; const n = parseInt($("#plS", r).value, 10); if (n > 0 && rows.some((p) => Number(p.spot) === n) && !confirm(`Spot ${n} was already logged. Log it again?`)) return; go.disabled = true; try { draw(await be.pullAdd({ spot: $("#plS", r).value, by: $("#plB", r).value, card: $("#plC", r).value, value: $("#plV", r).value, hit: $("#plH", r).checked }, storeId)); toast("Added"); } catch (e) { go.disabled = false; toast(plainErr(e.message)); } };
      if ($("#plClr", r)) $("#plClr", r).onclick = async () => { if (confirm(`Clear all ${rows.length} pulls? Copy your list first if you still have to pack them.`)) draw(await be.pullsClear(storeId)); };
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
  if (/\b(clear|hide)( the)? card\b|\bclear (the )?screen\b/.test(s)) { return (await be.liveClear?.()) === false ? "That didn't reach the stream" : "Card cleared"; }
  return null;
}
function openVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const draw = (r) => {
    r.innerHTML = `<h3 style="margin:0 0 6px">Voice control</h3>
      ${SR ? "" : `<div class="cpnote bad">This browser can't listen. Use Chrome or Edge on the PC (localhost link), or Safari on the secure app link.</div>`}
      <button class="btn ${VOICE.on ? "" : "sec"}" id="vcGo">${VOICE.on ? "Listening… tap to stop" : "Start listening"}</button>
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
  const save = async () => { b = await be.chaseSave(b, storeId); draw(); if (b.sent === false) toast("Saved, but it didn't reach the stream. Check your internet"); };
  const imgOf = (it) => it.attributes?.img_official?.url || it.card_pick?.image || (firstPhoto(it) ? (online ? urls[firstPhoto(it)] || "" : `/api/photo/${firstPhoto(it)}`) : "");
  if (online) for (const x of b.items) if (!x.img && x.item_id) { const i = items.find((y) => y.id === x.item_id); if (i) x.img = await boardPic(imgOf(i)); }   // small photos stay on each device, so rebuild them here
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
      <div class="cpnote">In OBS: <b>+ (Sources) → Browser</b>, paste the link, set 1920 × 1080. Background is see-through. On a phone-shaped stream, turn on <b>Chase cards</b> in Stream overlay instead.</div>
      ${[["wall", "Back-wall TV (big grid)"], ["side", "Side of the stream"], ["bar", "Bottom bar"]].map(([k, l]) => `<div style="display:flex;gap:6px;align-items:center;margin-top:6px"><span style="flex:1 1 auto;min-width:0;font-size:13px">${l}</span><button class="btn sm" data-copy="${k}">Copy link</button><button class="btn sm ghost" data-open="${k}">Preview</button></div>`).join("")}
      <div style="display:flex;gap:8px;margin-top:14px"><button class="btn ghost" id="chReset">Clear all hits</button><button class="btn ghost" id="chClear">New board</button></div>`;
    const commit = () => { b.title = $("#chT", r).value; b.note = $("#chN", r).value; };
    $("#chT", r).onchange = $("#chN", r).onchange = async () => { commit(); await save(); };
    r.querySelectorAll("[data-hit]").forEach((el) => el.onclick = async () => {
      const x = b.items.find((i) => i.id === el.dataset.hit); const by = x.hit ? "" : (prompt("Who pulled it? (optional)") || "");
      b = await be.chaseHit(x.id, !x.hit, by, storeId, x.hit || !online ? "" : await hitPic(x)); draw(); });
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
const boardPic = (u, w = 150, q = 0.55) => !u || !/\/storage\/v1\//.test(u) ? Promise.resolve(u || "") : new Promise((ok) => {
  const im = new Image(); im.crossOrigin = "anonymous"; im.onerror = () => ok("");
  im.onload = () => { try { const c = document.createElement("canvas"); c.width = w; c.height = Math.min(Math.round(w * 1.6), Math.round(w * im.height / im.width)); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL("image/jpeg", q)); } catch { ok(""); } };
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
let sheetPopSkip = false, sheetGone = null, running = false;
function closeSheet(fromBack) {
  $("#scrim").classList.remove("on"); $("#sheet").classList.remove("on"); letSleep(); const f = sheetOnClose, gone = sheetGone; sheetOnClose = sheetGone = null; gone?.(); f?.();
  if (fromBack !== true && history.state?.vdSheet) { sheetPopSkip = true; history.back(); }   // drop the entry the sheet added
}
window.addEventListener("popstate", () => {
  const open = $("#sheet")?.classList.contains("on");
  if (sheetPopSkip) { sheetPopSkip = false; if (open) history.pushState({ vdSheet: 1 }, ""); return; }   // a new sheet opened right after closing one
  if (open) closeSheet(true);
});
// Swipe screen on a PC: right arrow = yes, left arrow = no, same as the buttons.
document.addEventListener("keydown", (e) => {
  if (!["ArrowLeft", "ArrowRight"].includes(e.key) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || $("#sheet")?.classList.contains("on") || !$("#s-swipe")?.classList.contains("on") || $(".fullv") || $("#scanRoot .scan") || document.activeElement?.closest?.(".gallery") || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
  const b = $(e.key === "ArrowRight" ? "#bYes" : "#bNo"); if (b && !b.disabled) { e.preventDefault(); b.click(); }
});
// Escape closes the open sheet (PC / keyboard).
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#sheet")?.classList.contains("on")) { e.preventDefault(); closeSheet(); } });
$("#scrim").onclick = closeSheet; $("#sheetX").onclick = () => closeSheet();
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
let itemsOf = "";   // whose items are on screen: right after a store switch it can still be the last store's
let snaps = [], items = [], shows = [], urls = {}, mergedItems = [];
const snap = { mode: "package", cat: "", src: "", shots: {}, extras: [], orders: [], how: "order" };
// How'd you get it? (package mode). Each changes the photo slots and how cost is handled.
const HOW = {
  order: { l: "Online order", s: "label + each order", unit: "Order", add: "+ Another order in this box" },
  receipt: { l: "Store / show", s: "receipt + each item", unit: "Item", add: "+ Another item from this receipt" },
  collection: { l: "Old collection", s: "$0, adopted in", unit: "Item", add: "+ Another item" },
  free: { l: "Free / extra", s: "$0 giveaway", unit: "Item", add: "+ Another item" },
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

let who = null, listening = false;
async function boot() {
  be ??= await makeBackend(cfg);
  if (be.demo && !$(".demo-flag")) { document.body.insertAdjacentHTML("beforeend", `<button class="demo-flag" id="demoOut">Sample · Sign in</button>`); $("#demoOut").onclick = () => { location.search = ""; }; }
  if (!listening) { listening = true; be.onAuth?.((uid) => { if (uid !== undefined && uid === who) return; boot(); }); }   // once, and only when the person really changes
  let session = await be.session(); who = session?.user?.id || "";
  if (!session && be.demo) { await be.signInEmail("guest@demo"); session = await be.session(); }   // sample mode needs no account
  if (!session) return gateSignIn();
  await be.acceptInvites?.().catch(() => 0);
  stores = await be.stores();
  if (!stores.length && be.demo) { await be.createStore("Sample shop", "reseller"); stores = await be.stores(); }
  if (!stores.length) return gateCreateStore();
  storeId ||= localStorage.getItem("vi_store") || "";
  if (!stores.some((s) => s.id === storeId)) storeId = stores[0].id;
  localStorage.setItem("vi_store", storeId);
  $("#storePill").classList.toggle("hide", stores.length < 2);
  $("#store").innerHTML = stores.map((s) => `<option value="${s.id}" ${s.id === storeId ? "selected" : ""}>${esc(s.name)}</option>`).join("");
  $("#gate").classList.add("hide"); $("#app").classList.remove("hide");
  paintIcons(); if (!draftReady) await restoreDraft(); drawSnap(); refresh(); warnPrices(); flushBox(); sendWaiting();
  if (/[?&]live\b/.test(location.search) && be.overlayGet) { show("shows"); await refresh(); livePad(); return; }   // an OBS dock opens straight on the controls
  const last = /snap\.html$/.test(location.pathname) ? null : localStorage.getItem("vi_tab"); show(/snap\.html$/.test(location.pathname) ? "snap" : last && !["snap", "more"].includes(last) && $(`#tabs button[data-t="${last}"]`) ? last : "inv");
}
function dropStore() { storeId = itemsOf = ""; snaps = []; items = []; shows = []; mergedItems = []; urls = {}; localStorage.removeItem("vi_tab"); }   // signed out: stop asking for the last person's things and forget them
function gateSignIn() { dropStore();
  $("#app").classList.add("hide"); const g = $("#gate"); g.classList.remove("hide");
  g.innerHTML = `<div class="hero-logo">${ic("vault")}</div>
    <h1>Inventory that checks itself in.</h1>
    <p>Snap the package. Vault Reader reads it, verifies the cert, pulls pop and comps, and matches the order you already paid for.</p>
    ${window.VI_CONFIG?.APPLE ? `<button class="btn apple" id="gApple">${ic("apple")}Sign in with Apple</button>
    <div class="or">or</div>` : ""}
    <div class="field"><input class="in" id="gEmail" aria-label="Email" type="email" autocomplete="email" placeholder="you@email.com"></div>
    <button class="btn" id="gGo">${ic("mail")}Email me a sign-in code</button>
    <div id="gCodeBox" class="hide"><div class="field"><input class="in" id="gCode" aria-label="Code from the email" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="6-digit code" style="text-align:center;letter-spacing:6px;font-size:22px"></div>
    <button class="btn" id="gVerify">Sign in</button></div>
    <div class="note gsay" id="gMsg" role="status">${be.demo ? "Demo mode: any email works, nothing leaves this phone." : ""}</div>
    <button class="btn ghost" id="gDemo">Look around first, no account</button>
    ${be.signInPassword ? `<button class="linkish" id="gPwShow">Sign in with a password</button>
    <div id="gPwBox" class="hide"><div class="field"><input class="in" id="gPw" aria-label="Password" type="password" autocomplete="current-password" placeholder="Password"></div><button class="btn sec" id="gPwGo">Sign in</button></div>` : ""}
    <div class="note" style="font-size:12px">By signing in you agree to the <a href="terms.html" target="_blank" style="color:var(--gold)">Terms</a> and <a href="privacy.html" target="_blank" style="color:var(--gold)">Privacy policy</a>.</div>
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
      $("#gMsg").textContent = window.Capacitor?.isNativePlatform?.() ? "We emailed you a code. Type it here." : "We emailed you a code. Type it here (or tap the link in the email).";
      $("#gCodeBox").classList.remove("hide"); $("#gGo").textContent = "Send a new code"; $("#gCode").focus();
    } catch (e) { $("#gMsg").textContent = plainErr(e.message); }
  };
  const verify = async () => {
    const email = $("#gEmail").value.trim(), code = $("#gCode").value.replace(/\D/g, "");
    if (code.length < 6) return $("#gMsg").textContent = "Enter the code from the email.";
    $("#gVerify").disabled = true;
    $("#gMsg").textContent = "Checking the code…"; try { await be.verifyCode(email, code); } catch (e) { $("#gMsg").textContent = plainErr(e.message); } finally { $("#gVerify").disabled = false; }
  };
  $("#gVerify").onclick = verify;
  $("#gCode").oninput = () => { if ($("#gCode").value.replace(/\D/g, "").length === 6) verify(); };
}
function gateCreateStore() { dropStore();
  $("#app").classList.add("hide"); const g = $("#gate"); g.classList.remove("hide");
  g.innerHTML = `<div class="hero-logo">${ic("store")}</div><h1>How will you use Vault?</h1><p>You can switch anytime in settings.</p>
    <div class="gside" id="gSide"><button data-m="collector" aria-pressed="false">${ic("cards")}<b>Collector</b><small>Track my collection</small></button><button data-m="reseller" class="on" aria-pressed="true">${ic("store")}<b>Seller</b><small>Buy, sell and stream</small></button></div>
    <div class="field" style="margin-top:12px"><input class="in" id="gName" maxlength="120" placeholder="Name (e.g. Vault Decks)"></div>
    <button class="btn" id="gMk">Get started</button><div class="note gsay" id="gMsg" role="status"></div><button class="linkish" id="gOut">Wrong account? Sign out</button>`;
  $$("#gSide button").forEach((b) => (b.onclick = () => { $$("#gSide button").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); $("#gName").placeholder = b.dataset.m === "collector" ? "Name (e.g. My Collection)" : "Store name (e.g. Vault Decks)"; }));
  $("#gMk").onclick = async () => {
    const mode = $("#gSide .on")?.dataset.m || "reseller", n = $("#gName").value.trim() || (mode === "collector" ? "My Collection" : "My Store"); $("#gMk").disabled = true;
    try { const s = await be.createStore(n, mode); storeId = s.id; localStorage.setItem("vi_store", storeId); boot().catch(() => location.reload()); } catch (e) { $("#gMk").disabled = false; $("#gMsg").textContent = plainErr(e.message); }
  };
  $("#gOut").onclick = () => be.signOut();
}
$("#store").onchange = () => { storeId = $("#store").value; localStorage.setItem("vi_store", storeId); refresh(); };

// ====================================================================== tabs + refresh
// ---- Collector / Seller sides: same app, the seller-only parts (shows, wheels, SKUs, profit) hide for collectors
const isStaff = () => stores.find((s) => s.id === storeId)?.role === "staff";
// The side belongs to the store. Staff can't change that, so their pick is just how it looks on their own device.
const isCollector = () => { const mine = isStaff() ? localStorage.getItem("vd_side_" + storeId) : null; return (mine || stores.find((s) => s.id === storeId)?.mode) === "collector"; };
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
  // Snap opens where you left it. First time: a card in hand for collectors, a package for sellers. Never while photos are waiting on the screen.
  if (!Object.keys(snap.shots || {}).length && !snap.extras?.length && ["package", "item"].includes(snap.mode)) { const m = localStorage.getItem("vd_snapmode") || (c ? "item" : "package"); if (m !== snap.mode && ["package", "item"].includes(m)) { snap.mode = m; drawSnap(); } }
  if ((c || !can("shows")) && tab === "shows") show("inv");
  if (!c && tab === "shop") { localStorage.setItem("vi_xmode", "shop"); show("explore"); }
  if (location.hash === "#keys" && tab !== "more") show("more");
}
let tab = "snap";
// Collector / Seller switch, always at the top.
$$("#sideSw button").forEach((b) => (b.onclick = async () => {
  if ((b.dataset.m === "collector") === isCollector()) return;
  if (isStaff()) localStorage.setItem("vd_side_" + storeId, b.dataset.m);
  else try { await be.updateStore(storeId, { mode: b.dataset.m }); stores = await be.stores(); } catch (e) { return toast(plainErr(e.message)); }
  if (!$("#wheelBox").hidden) { $("#invMain").hidden = false; $("#wheelBox").hidden = true; }
  Object.assign(inv, { status: "in_hand", cat: "all", plan: "all" }); applySide(); drawTab();
}));
// The Vault tab always goes back to the photos, out of the wheel or a filtered list.
$("#meBtn").onclick = () => show("more");
$$("#tabs button").forEach((b) => (b.onclick = () => { if (b.dataset.t === "inv") { inv.tools = false; if (inv.plan === "seq" || inv.plan === "pc") Object.assign(inv, { status: "in_hand", plan: "all" }); $("#invMain").hidden = false; $("#wheelBox").hidden = true; } show(b.dataset.t); }));
function show(t) {
  tab = t; localStorage.setItem("vi_tab", t);
  $$("#tabs button").forEach((x) => { const here = x.dataset.t === (t === "swipe" ? "inv" : t); x.classList.toggle("on", here); here ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current"); });
  $("#meBtn").classList.toggle("on", t === "more");
  $$(".screen").forEach((x) => x.classList.toggle("on", x.id === "s-" + t));
  window.scrollTo({ top: 0 });
  drawTab();
}
function valueRules() { const st = stores.find((s) => s.id === storeId) || {}; return { ...W.VALUE_DEFAULTS, ...(st.settings?.value_rules || {}) }; }
// Double-check banner: a price that failed the second check, or one you set and locked.
function priceCheckBox(i) {
  if (!be.confirmPrice || i.status === "sold") return "";
  if (i.price_locked) return `<div class="pcheck ok">Price set by you · automatic updates won't change it <button class="chip" data-pc-unlock="${i.id}">Unlock</button></div>`;
  // A slab with no grade can only get the raw-card price: ask for the grade right here.
  if (i.type === "slab" && !i.grade && be.refreshPrices && be.updateItem) return `<div class="pcheck"><b>No grade saved</b>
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
      let why = ""; const r = await be.refreshPrices(storeId, [id]).catch((x) => { why = x.message; return null; });
      toast(why ? `${co} ${g} saved. Price: ${why}` : r?.priced ? `${co} ${g} saved and priced ✓` : `${co} ${g} saved. No price found yet: try "Which one is it?"`, 5000);
    }
    else if (b.dataset.pcOk) { await be.confirmPrice(b.dataset.pcOk); toast("Confirmed ✓ The app learns from this"); }
    else if (b.dataset.pcFix) { const v = prompt("What is it worth? (USD)"); if (v == null || v === "") return; await be.fixPrice(b.dataset.pcFix, v); toast("Price set and locked ✓"); }
    else { await be.unlockPrice(b.dataset.pcUnlock); toast("Unlocked: automatic prices can update it again"); }
    closeSheet(); await refresh();
  } catch (er) { toast(er.message, 6000); }
});
// One item, one lookup: today's price list first (free), same rules and second check as everywhere else.
document.addEventListener("click", (e) => { if (e.target.closest("[data-bring]")) bringList(); if (e.target.closest("[data-typein]")) typeIn(); if (e.target.closest("[data-first]")) $('#tabs button[data-t="snap"]').click(); });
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
let offNote = false;
async function refresh() {
  if (!storeId) return;
  applySide(); checkNews(); const held = sales().list();   // read before the load, so a sale that goes in meanwhile still shows
  const sid = storeId;   // switched stores while this was loading: the newer load wins, never one store's items under the other's name
  try { const got = await Promise.all([be.snaps(sid), be.items(sid), be.shows(sid)]); if (sid !== storeId) return; [snaps, items, shows] = got; itemsOf = sid; }
  catch (e) { if (!offNote) toast(plainErr(e.message)); offNote = true; return; }   // say it once, not every 12 seconds
  offNote = false;
  mergedItems = items.filter((i) => i.status === "merged");   // kept for Unmerge
  items = markSets(items.filter((i) => i.status !== "merged").map(withWorth));   // merged copies live on inside the kept row
  ({ items, shows } = withWaiting(items, shows, held)); drawSaleBar();
  urls = await be.photoUrls([...snaps.flatMap((s) => (s.photos || []).map((p) => p.storage_path)), ...items.map(firstPhoto)]);
  const rev = snaps.filter((s) => s.status === "review" && s.mode !== "check");
  $("#bSwipe").textContent = rev.length; $("#bSwipe").dataset.n = rev.length;
  const rb = $("#revBar"); if (rb) { rb.hidden = !rev.length; rb.innerHTML = `<b>${rev.length} new scan${rev.length > 1 ? "s" : ""} to review</b><span>Swipe through →</span>`; rb.onclick = () => show("swipe"); }
  if ($("#swBack")) $("#swBack").onclick = () => show("inv");
  drawQueue(); drawTab(true);
}
function drawTab(quiet = false) {   // quiet = a data refresh, not the user opening the tab
  if (tab === "swipe" && !$("#rc")) drawDeck();
  if (tab === "inv") ($("#wheelBox").hidden ? drawInv() : drawWheel());
  if (tab === "shows") drawShows();
  if (tab === "explore") drawExplore(quiet);
  if (tab === "more") drawMore();
  if (tab === "shop" && !(quiet && $("#shopTab").childElementCount)) drawShop($("#shopTab"), { openSheet, closeSheet, toast: (m, ms) => toast(plainErr(m), ms), be, shrink }).catch((e) => toast("Shop didn't load: " + plainErr(e.message)));
}
document.addEventListener("error", (e) => {   // a photo that won't load shows the item's letter, not a broken picture
  const im = e.target; if (im?.tagName !== "IMG") return;
  const box = im.closest(".vpic"); if (!box) { if (im.matches(".ihero img,.thumb")) im.style.visibility = "hidden"; return; }
  im.outerHTML = `<i>${esc((box.nextElementSibling?.textContent.trim() || "?").slice(0, 1).toUpperCase())}</i><small>Photo didn't load</small>`;
}, true);
setInterval(() => { if (!document.hidden && !$("#rc") && !document.activeElement?.closest?.("#wheelBox") && !$("#sheet").classList.contains("on") && !$(".scan")) refresh(); }, 12000);

// ====================================================================== SNAP
function drawSnap() {
  $$("#modeSeg button").forEach((b) => {
    b.classList.toggle("on", b.dataset.mode === snap.mode);
    b.onclick = () => { snap.mode = b.dataset.mode; if (["package", "item"].includes(snap.mode)) localStorage.setItem("vd_snapmode", snap.mode); snap.shots = {}; snap.extras = []; snap.orders = []; drawSnap(); };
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
    if (!be.demo && who && !saidYes()) { const k = okKey(); be.hasConsent().then((y) => y && localStorage.setItem(k, "1")).catch(() => {}); }
    // Ask before the camera opens, never after the photo is taken.
    $("#rapidIn").onclick = (e) => { if (be.demo || saidYes()) return; e.preventDefault(); ensureConsent().then((ok) => ok && toast("Ready. Tap Rapid snap again.")); };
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
      if (!be.certLookup) return toast("Slab check needs the online app");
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
  } else if (ok) { $("#snapNote").classList.remove("err"); clearDraft(); snap.shots = {}; snap.extras = []; snap.orders = []; ["#hint", "#cost", "#pCond", "#pOrd"].forEach((x) => ($(x).value = "")); $("#pQty").value = "1"; drawSnap(); $("#snapNote").textContent = "Got it ✓ Snap the next one."; }
  else $("#send").disabled = false;
};

// ---------------------------------------------------------------- send queue (online)
const boxDb = () => new Promise((res, rej) => { const r = indexedDB.open("vault-outbox", 1); r.onupgradeneeded = () => r.result.createObjectStore("jobs"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const boxDo = async (mode, fn) => { const d = await boxDb(); return new Promise((res, rej) => { const t = d.transaction("jobs", mode), q = fn(t.objectStore("jobs")); t.oncomplete = () => { d.close(); res(q?.result); }; t.onerror = t.onabort = () => { d.close(); rej(t.error); }; }); };
let waiting = [];
const box = outbox({
  store: { all: () => boxDo("readonly", (s) => s.getAll()), put: (id, v) => boxDo("readwrite", (s) => s.put(v, id)), del: (id) => boxDo("readwrite", (s) => s.delete(id)) },
  send: async (j) => { if (j.user !== who) throw new Error("not allowed: saved by another account"); await be.createSnap(j.storeId, { ...j.snap, id: j.id, photos: j.snap.photos.map((p) => ({ kind: p.kind, blob: fromStore(p.blob) })) }); },
  mine: (j) => j.user === who,   // another person's snaps on this phone wait for them
  sent: (j) => readSent(j.id, j.snap.as),
  changed: () => { drawWaiting(); },
});
async function drawWaiting() {
  waiting = be?.outbox ? (await box.list()).filter((j) => j.user === who) : []; const el = $("#outbox"); if (!el) return;
  const stuck = waiting.filter((j) => j.stuck).length; el.hidden = !waiting.length || (!stuck && !waiting.some((j) => j.tries));
  el.innerHTML = el.hidden ? "" : `<span><b>${waiting.length} snap${waiting.length > 1 ? "s" : ""} saved on this phone</b>${stuck ? "Something's stopping " + (stuck > 1 ? "them" : "it") + " from sending" : "Sends by itself when you have signal"}</span><button class="btn sm" id="obGo">Send now</button>${stuck ? `<button class="btn sm ghost" id="obDel">Delete</button>` : ""}`;
  if ($("#obDel")) $("#obDel").onclick = async () => { const bad = waiting.filter((j) => j.stuck), n = bad.reduce((a, j) => a + (j.snap?.photos?.length || 0), 0); if (!confirm(`Delete ${bad.length === 1 ? "this snap" : `these ${bad.length} snaps`} (${n} photo${n === 1 ? "" : "s"}) from this phone? They were never sent.\n\nReason: ${plainErr(bad[0].error)}`)) return; for (const j of bad) await box.drop(j.id); };
  if ($("#obGo")) $("#obGo").onclick = async (e) => { e.target.disabled = true; await flushBox(true); const j = waiting.find((x) => x.error); if (j) toast(plainErr(j.error), 6000); };
}
async function flushBox(force) { if (!be?.outbox || !who) return; const go = () => box.flush(force).catch(() => 0); if (navigator.locks) await navigator.locks.request("vd-outbox", go); else await go(); await drawWaiting(); }   // two open tabs take turns
// Sales typed in Run the show with no signal: kept on this phone, sent by themselves, and nothing is written over a sale made somewhere else.
const sales = (sid = storeId) => saleQueue(`vd_sales_${who}_${sid}`); let salesGoing = null, saleMiss = 0;
const heldSales = () => stores.flatMap((x) => sales(x.id).list().map((e) => ({ ...e, sid: x.id })));   // every store you have, not only the one on screen
function holdSale(i, sale) {   // sale = { price, on, fees, ship, show, buyer }
  saleMiss = Date.now(); const at = new Date().toISOString();
  sales().add({ id: i.id, ...sale, at, title: englishTitle(i), maybe: navigator.onLine !== false, profit: +(sale.price - (sale.fees || 0) - (Number(sale.ship ?? i.ship_cost) || 0) - (i.cost || 0) * (i.qty || 1)).toFixed(2) }); drawSaleBar();
  return { status: "sold", sold_price: sale.price, sold_on: sale.on, sold_at: at, fees: sale.fees };
}
// One sale, any screen: goes straight in, or waits on this phone if the line is down. Never over a sale made somewhere else.
async function sellOne(i, sale, ms = 10000) {
  if (!be.sellIfOpen) return { row: await be.sellItem(i.id, sale), kept: false };
  const waiting = () => sales().list().some((x) => x.id === i.id && !x.clash);
  if (waiting()) { const row = holdSale(i, sale); await inTime(sendWaiting(), ms).catch(() => {}); const no = sales().list().find((x) => x.id === i.id && x.clash); if (no) { sales().drop(i.id); drawSaleBar(); await refresh(); throw new Error(`It was already sold somewhere else${typeof no.clash === "string" ? ` (${no.clash})` : ""}. Check the item.`); } return { row, kept: waiting() }; }   // an earlier one of ours is still being settled: it has to go through the same line
  const at = new Date().toISOString();
  try { if (navigator.onLine === false) throw new Error("Failed to fetch"); if (!(await inTime(be.sellIfOpen(i.id, { ...sale, at }), ms))) throw new Error("It was already sold somewhere else. Close this and check the item."); }
  catch (e) { if (!netDown(e.message)) throw e; return { row: holdSale(i, sale), kept: true }; }
  saleMiss = 0; sales().drop(i.id); return { row: { status: "sold", sold_price: sale.price, sold_on: sale.on, sold_at: at, fees: sale.fees, ...(sale.ship != null ? { ship_cost: sale.ship } : {}) }, kept: false };
}
function drawSaleBar() {
  const el = $("#saleBar"); if (!el) return; const l = heldSales().filter((e) => !e.undo), bad = l.filter((e) => e.clash); el.hidden = !l.length;
  el.innerHTML = bad.length ? `<b>${bad.length} sale${bad.length > 1 ? "s need" : " needs"} a look</b><span>See why →</span>` : `<b>${l.length} sale${l.length > 1 ? "s" : ""} saved on this phone</b><span>Sends by itself</span>`;
  el.onclick = () => bad.length ? saleSheet() : sendWaiting(true);
}
function saleSheet() {
  const bad = heldSales().filter((e) => e.clash); if (!bad.length) return closeSheet();
  openSheet(`<h3>Sales that didn't go in</h3><div class="cpnote">You typed these with no connection. Nothing was changed.</div>${bad.map((e) => `<div class="salefix"><b>${esc(e.title || "Item")}</b><span>${money2(e.price)}${e.buyer ? " to " + esc(e.buyer) : ""} · ${esc(e.clash)}</span><div class="ovbtn"><button class="btn sec sm" data-sid="${esc(e.sid)}" data-again="${esc(e.id)}">Try again</button><button class="btn ghost sm" data-sid="${esc(e.sid)}" data-gone="${esc(e.id)}">Remove</button></div></div>`).join("")}`, (r) => {
    $$("[data-again]", r).forEach((b) => (b.onclick = async () => { b.disabled = true; sales(b.dataset.sid).mark(b.dataset.again, { clash: null }); await sendWaiting(true); saleSheet(); }));
    $$("[data-gone]", r).forEach((b) => (b.onclick = () => { sales(b.dataset.sid).drop(b.dataset.gone); drawSaleBar(); saleSheet(); }));
  });
}
function sendWaiting(loud) {
  if (!be?.sellIfOpen || !heldSales().some((e) => !e.clash)) return Promise.resolve();
  const go = async () => { const t = { sent: 0, clash: 0 }; for (const sid of new Set(heldSales().filter((e) => !e.clash).map((e) => e.sid))) { const x = await sendSales(sales(sid), () => inTime(be.items(sid), 20000), be, (id) => closeListings([id])); t.sent += x.sent; t.clash += x.clash; } return t; };
  return salesGoing ||= (async () => {
    try { const x = navigator.locks ? await navigator.locks.request("vd-sales", go) : await go();
      if (x?.sent) toast(`${x.sent} saved sale${x.sent > 1 ? "s" : ""} went in`); else if (loud && !x?.clash && heldSales().some((e) => !e.undo && !e.clash)) toast("No connection yet. Your sales are safe on this phone.");
      if (x?.clash) dispatchEvent(new Event("vd-clash"));
      if ((x?.sent || x?.clash) && !$("#sheet").classList.contains("on")) refresh();
    } catch (e) { if (loud) toast(plainErr(e.message)); } finally { salesGoing = null; drawSaleBar(); }
  })();
}
addEventListener("online", () => sendWaiting()); setInterval(() => { if (!document.hidden) sendWaiting(); }, 30000);
const plainErr = (m) => (/load failed|failed to fetch|networkerror|network request|timed? ?out/i.test(m || "") ? "No connection right now." : /^not allowed: saved/.test(m || "") ? "These were saved by another account on this phone." : /scan pack or move up/.test(m || "") && !cfg.IAP ? "You've used this month's free scans. They start over on the 1st." : m || "That didn't work. Try again.");
// Nothing you tap fails quietly: if a save falls over and its own screen didn't say so, this does. Only right after a tap, so background refreshes stay silent.
let tapAt = 0; for (const ev of ["pointerdown", "click", "keydown", "change"]) addEventListener(ev, () => { tapAt = Date.now(); }, true);
addEventListener("unhandledrejection", (e) => { const x = e.reason, m = String(x?.message || x || ""); if (Date.now() - tapAt > 15000 || !m || /Abort|NotAllowed/.test(x?.name || "")) return; const said = plainErr(m); if (said !== "No connection right now." && x?.name !== "Error") return; toast(`That didn't go through. ${said}`, 6000); });
addEventListener("online", () => flushBox()); document.addEventListener("visibilitychange", () => { if (!document.hidden) flushBox(); }); setInterval(() => { if (waiting.length && !document.hidden) flushBox(); }, 30000);
// Once it's on the server: read it, and pop up the answer for a price check.
function readSent(id, mode) {
  reading.add(id); refresh();
  be.readSnap(id).then(async () => { if (mode === "check") { await refresh(); const s = snaps.find((x) => x.id === id); if (s) checkSheet(s); } })
    .catch((e) => toast("Read failed: " + plainErr(e.message))).finally(() => { reading.delete(id); refresh(); });
}
async function sendSaved(photos, args) {
  const parts = batches(photos, args.cost), jobs = [];
  for (const b of parts) { const blobs = await Promise.all(b.photos.map(async (p) => ({ kind: p.kind, blob: await toStore(p.blob) })));
    jobs.push(await box.add({ id: crypto.randomUUID(), user: who, storeId, snap: { ...args, as: args.mode, cost: b.cost, photos: blobs, hint: [args.hint, b.of > 1 ? `Part ${b.part} of ${b.of} of one package` : ""].filter(Boolean).join(" | ") } })); }
  // Saved. From here nothing can lose them, so the screen is free for the next one.
  flushBox().then(() => { if (waiting.some((w) => jobs.some((j) => j.id === w.id))) toast("No signal: saved on this phone, sends by itself later", 5000); });
  return true;
}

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
    const args = { mode, hint: [hint, extra, mode === "scan" ? $("#hint").value.trim() : ""].filter(Boolean).join(" | "), category: snap.cat, source: snap.src, cost: free ? 0 : num($("#cost").value), meta };
    if (be.outbox) return await sendSaved(photos, args);
    const id = await be.createSnap(storeId, { ...args, photos });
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

const okKey = () => `vd_ai_ok_${who}_${CONSENT_VERSION}`, saidYes = () => !!who && localStorage.getItem(okKey()) === "1";
async function ensureConsent() {
  let yes = null; try { yes = await be.hasConsent(); } catch { if (saidYes()) return true; }   // no signal: a yes given before on this phone counts, and the server checks again
  if (who) yes ? localStorage.setItem(okKey(), "1") : yes === false && localStorage.removeItem(okKey());
  if (yes) return true;
  return new Promise((res) => {
    openSheet(`<h3>Photos are read by AI</h3>
      <p style="color:var(--mute);font-size:15px">To identify your items, the photos you snap (including shipping labels, which show names and addresses) are sent to <b style="color:var(--ink)">Vault Reader, powered by Anthropic's Claude</b>, a third-party AI service, through our servers. It returns what it reads: item, grade, cert, label details.</p>
      <button class="btn" id="cYes">I agree, read my photos</button><button class="btn sec small" id="cNo">Not now</button>
      <div class="feat">${ic("shield")}<div><b>Used only to read your items</b>Anthropic doesn't use API data to train its models. Photos are stored privately for your store, and you can delete them anytime.</div></div>
      <div class="feat">${ic("doc")}<div><b>Details</b><a href="privacy.html" target="_blank" style="color:var(--gold)">Privacy policy</a></div></div>`, (r) => {
      $("#cYes", r).onclick = async (e) => { e.target.disabled = true; try { await be.giveConsent(); if (who) localStorage.setItem(okKey(), "1"); res(true); closeSheet(); } catch (x) { e.target.disabled = false; toast(plainErr(x.message) + " Your photos are still here.", 5000); } };
      $("#cNo", r).onclick = () => closeSheet();
    }, { onClose: () => res(false) });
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
  const g = it.comps?.grades || []; const f = (p) => g.find(p)?.price ?? null; const now = String(it.grade || "").match(/\d+(\.\d)?/)?.[0], psa = /psa/i.test(it.grader || "");
  return [["Raw", f((x) => x.grade === "raw"), !it.grader], ["PSA 8", f((x) => x.grade === "8" && !x.grader), psa && now === "8"], ["PSA 9", f((x) => x.grade === "9" && !x.grader), psa && now === "9"],
    ["PSA 10", f((x) => x.grader === "PSA" && x.grade === "10"), psa && now === "10"]].filter(([, p]) => p != null).map(([label, price, n]) => ({ label, price, now: !!n }));
}
// What the slab scanner can do here. read = one photo to Vault Reader, as a price check (never lands in inventory).
// Is this card in a wheel, or planned for one? Then it goes on stream without a price. A raw card has no cert, so its name, set and number count too.
const inWheel = (c) => wheelMatch(c, items.filter((it) => W.planOf(it).plan === "wheel" || shows.some((sh) => (sh.wheel || sh.format === "wheel") && sh.status !== "done" && sh.show_items?.some((x) => x.item_id === it.id)) || !!wheel?.picks?.some((p) => W.partsOf(p).some((x) => x.id === it.id))));
// Every card goes on stream through here, so the wheel rule can't be missed.
// While a wheel show is live (or a wheel card goes up), the message and countdown can't mention money either.
const wheelOn = async (on) => { const now = on || shows.some((sh) => (sh.wheel || sh.format === "wheel") && sh.status === "live"); try { if (be.overlaySave && !!(await be.overlayGet(storeId)).wheel !== now) await be.overlaySave({ wheel: now }, storeId); } catch { /* the card still goes out without its price */ } };
async function goLive(card, quiet) { const w = inWheel(card); await wheelOn(w); const x = await be.livePush(noWheelPrice(card, w), storeId); if (card?.title !== "Test card") { const k = "vd_recent_" + storeId, id = (c) => [c.cert, c.title, c.set, c.number].join("|"); try { localStorage.setItem(k, JSON.stringify([{ ...card, hold: undefined, next: undefined, img: /^data:/.test(card.img || "") ? "" : card.img }, ...JSON.parse(localStorage.getItem(k) || "[]").filter((c) => id(c) !== id(card))].slice(0, 6))); } catch { /* full */ } } if (!quiet) toast(x?.shown || x?.viewers ? (w ? "On stream ✓ (in a wheel: price hidden)" : "On stream ✓") : "Sent, but no overlay is open"); return x; }
const slabTools = () => ({ lookup: (c, g) => be.certLookup(c, g), push: be.livePush && ((card) => goLive(card, true)), read: be.demo ? null : async (blob, code) => {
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
  const col = { hot: "var(--yes)", maybe: "var(--warn)", no: "var(--dim)" }[u.verdict];
  const lab = { hot: "Grade it if it's clean", maybe: "Maybe: only if it's near perfect", no: "Keep it raw" }[u.verdict];
  return `<div style="border:1px solid ${col}66;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:13px">
    <b style="color:${col}">${lab}</b>
    <div style="display:flex;gap:14px;margin-top:4px;flex-wrap:wrap"><span>Raw <b>${money2(u.raw)}</b></span>${u.p9 != null ? `<span>PSA 9 <b>${money2(u.p9)}</b></span>` : ""}<span>PSA 10 <b style="color:${col}">${money2(u.p10)}</b></span></div>
    <div style="color:var(--dim);font-size:12px;margin-top:3px">After ${money(u.cost)} grading + shipping: PSA 10 nets ${u.net10 >= 0 ? "+" : ""}${money2(u.net10)}${u.net9 != null ? ` · PSA 9 nets ${u.net9 >= 0 ? "+" : ""}${money2(u.net9)}` : ""}. Check centering, corners, edges and surface first.</div></div>`;
}
function checkSheet(s) { if (running) return toast("Price check done. Open it under Scan after the show.");
  const hunt = /GRADE HUNT/.test(s.hint || "");
  let its = s.read?.items || [];
  if (hunt) its = its.map((it, i) => ({ ...it, _i: i, _u: gradeUpside(it) })).sort((a, b) => (b._u?.net10 ?? -1e9) - (a._u?.net10 ?? -1e9));
  const hot = hunt ? its.filter((x) => x._u?.verdict === "hot").length : 0;
  openSheet(`<h3>${hunt ? `Grade hunt: ${its.length} card${its.length === 1 ? "" : "s"}` : its.length ? (its.length > 1 ? its.length + " items found" : esc(its[0].title || "Item")) : "Couldn't tell what this is"}</h3>
    ${hunt ? `<div class="note" style="text-align:left">${hot ? `<b style="color:var(--yes)">${hot} worth grading if clean</b> · ` : "Nothing jumps out · "}best first. Values from PriceCharting; grading cost from your value rules.</div>` : ""}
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
          ${it.confidence ? `<span class="chip">${it.confidence}% sure</span>` : ""}</div>
        ${ownedBox(it)}
        ${upsideBox(it._u ?? gradeUpside(it))}
        ${c?.market ? `<div style="display:flex;justify-content:space-between;align-items:baseline"><span style="color:var(--mute);font-size:12px;letter-spacing:.08em">MARKET VALUE</span><b style="font-size:26px" class="val">${money(c.market)}</b></div>
          <div style="color:var(--dim);font-size:12px">${esc(c.source || "")}${c.live?.from ? ` · eBay listings from ${money(c.live.from)}` : ""}</div>`
          : `<div style="color:var(--mute);font-size:13px">We couldn't find a price for this one. Tap <b>eBay: what it sold for</b> below.</div>`}
        ${it.pop?.total ? `<div style="color:var(--mute);font-size:13px;margin-top:6px">Pop ${fmtN(it.pop.total)} at this grade · ${fmtN(it.pop.higher || 0)} higher</div>` : ""}
        ${it.notes ? `<div style="color:var(--dim);font-size:12px;margin-top:6px">${esc(it.notes)}</div>` : ""}
        <div class="sec-t" style="margin-top:12px">Look it up</div>
        <div class="group">${buyLinks(it).map(([l, u]) => `<a class="li" href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}<span class="r">↗</span></a>`).join("")}</div>
        ${be.livePush ? `<button class="btn sec small" data-live="${it._i ?? i}" style="margin-top:10px">Show on stream</button>` : ""}
        ${be.tickerOn && ["pack", "sealed"].includes(it.kind) && it.set_name ? `<button class="btn sec small" data-tick="${esc(it.set_name)}" style="margin-top:10px">Chase cards on stream</button>` : ""}
        <button class="btn sec small" data-bought="${it._i ?? i}" style="margin-top:10px">${hunt ? "Keep it: add to inventory" : "Bought it: add to inventory"}</button>
      </div>`;
    }).join("")}
    <button class="btn" id="ckDone">Done</button>`, (r) => {
    const keep = new Map(), many = its.length > 1, add = (m) => be.acceptSnap(s.id, (s.read?.items || []).map((_, j) => (m.has(j) ? { index: j, cost: m.get(j) ?? "" } : { index: j, skip: true })));
    $("#ckDone", r).onclick = async (e) => { e.target.disabled = true; try { if (keep.size) { await fixSaved(s, [...keep.keys()].sort((a, b) => a - b).map((index) => ({ index, typed: {} })), await add(keep)); toast(`${keep.size} added to inventory`); } else await be.closeSnap?.(s.id); closeSheet(); refresh(); } catch (x) { e.target.disabled = false; toast("Not added: " + plainErr(x.message), 6000); } };
    $$("[data-tick]", r).forEach((b) => (b.onclick = () => openTicker(b.dataset.tick)));
    $$("[data-live]", r).forEach((b) => (b.onclick = async () => { const it = (s.read?.items || [])[+b.dataset.live]; try { await goLive(liveCard(it)); } catch (e) { toast(e.message); } }));
    $$("[data-bought]", r).forEach((b) => (b.onclick = async () => {
      const n = +b.dataset.bought, was = b.dataset.say ||= b.textContent, tell = () => ($("#ckDone", r).textContent = keep.size ? `Add ${keep.size} to inventory` : "Done");
      if (keep.has(n)) { keep.delete(n); b.textContent = was; return tell(); }
      const said = prompt("What did you pay? $", ""); if (said === null) return; const paid = num(said.trim()); if (paid != null && !(paid >= 0)) return toast("Type the price as a number, like 25");
      if (many) { keep.set(n, paid); b.textContent = `✓ Keeping${paid != null ? `, paid ${money2(paid)}` : ""} · tap to undo`; return tell(); }
      b.disabled = true; try { await add(new Map([[n, paid]])); } catch (e) { b.disabled = false; return toast("Not added: " + plainErr(e.message), 6000); }
      closeSheet(); toast("Added to inventory"); refresh();
    }));
  });
}

function drawQueue() {
  const ready = (s) => s.mode === "check" && s.status === "review" && !reading.has(s.id);   // a price check you haven't closed
  const q = snaps.filter((s) => ["pending", "reading", "error"].includes(s.status) || reading.has(s.id) || (ready(s) && Date.now() - Date.parse(s.created_at) < 3 * 864e5)).slice(-12).reverse();
  $("#queueWrap").classList.toggle("hide", !q.length);
  $("#queue").innerHTML = q.map((s) => {
    const p = (s.photos || []).find((x) => x.kind !== "label") || s.photos?.[0];
    const dead = s.status === "reading" && !reading.has(s.id) && Date.now() - Date.parse(s.reading_at || s.created_at) > 180000, busy = !dead && (s.status === "reading" || reading.has(s.id));   // a read that was cut off gets its Retry back
    return `<div class="qrow">${p && urls[p.storage_path] ? `<img src="${esc(urls[p.storage_path])}" alt="">` : `<div class="ph"></div>`}
      <div class="t"><div>${busy ? "Vault Reader is reading…" : ready(s) ? esc(s.read?.items?.length > 1 ? `${s.read.items.length} items checked` : s.read?.items?.[0]?.title || "Price check") : s.status === "error" || dead ? "Couldn't read" : "Waiting"}</div>
      <div>${esc(s.error || [CAT[s.category || ""]?.l, SRC[s.source]].filter(Boolean).join(" · ") || s.mode)} · ${ago(s.created_at)}</div></div>
      ${busy ? `<div class="spin"></div>` : ready(s) ? `<div class="acts"><button data-open="${s.id}">Open</button></div>` : `<div class="acts"><button data-retry="${s.id}">${s.status === "pending" ? "Read" : "Retry"}</button><button data-del="${s.id}" aria-label="Delete">${ic("trash")}</button></div>`}</div>`;
  }).join("");
  $$("#queue [data-open]").forEach((b) => (b.onclick = () => { const s = snaps.find((x) => x.id === b.dataset.open); if (s) checkSheet(s); }));
  $$("#queue [data-retry]").forEach((b) => (b.onclick = () => readSent(b.dataset.retry, snaps.find((x) => x.id === b.dataset.retry)?.mode)));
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
    ${list.length ? list.map((it, i) => itemBlock(it, matches[i] || {}, i, list.length, s)).join("") : `<div class="it"><div class="ttl">Nothing recognized</div><div class="sub">Tap Fix and say what it is, or take a clearer photo.</div></div>`}
  </div></div>
  <div class="yn"><button class="no" id="bNo">${ic("x")}Fix</button>${list.length ? `<button class="yes" id="bYes">${ic("check")}${list.length > 1 ? `Log all ${list.length}` : "Log it"}</button>` : `<button class="no" id="bDel">${ic("trash")}Delete</button>`}</div>`;
  const rc = $("#rc");
  $$("[data-full]", rc).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); viewFull(b.dataset.full); }));
  if ($("#bDel")) $("#bDel").onclick = async () => { if (!confirm("Delete this snap and its photos?")) return; try { await be.deleteSnap(s); await refresh(); drawDeck(); } catch (e) { toast(plainErr(e.message)); } };
  if ($("#bYes")) $("#bYes").onclick = () => decide(s, true); $("#bNo").onclick = () => decide(s, false);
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
  const top = h.some((x) => x.level === "big") ? "Set this aside" : h.some((x) => x.level === "check") ? "Take a closer look" : "Good to know";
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
  const nq = total === 1 && !best ? Math.max(1, Math.round(Number(s.meta?.qty) || 1)) : 1;   // how many, as typed at Snap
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
    <div class="kicker">${esc(cat.l)}${total > 1 ? ` · ${i + 1} of ${total}` : ""}</div>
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
    ${it.notes ? `<div class="sub" style="margin-top:10px;font-size:13px">${esc(it.notes)}</div>` : ""}
    ${conf ? `<div class="conf">Vault Reader is ${conf}% sure<div class="bar"><i style="width:${conf}%;background:${conf >= 85 ? "var(--yes)" : conf >= 60 ? "var(--gold)" : "var(--no)"}"></i></div></div>` : ""}
    <details class="edit"><summary>Edit before logging ›</summary>
      <div class="field"><label>Log as</label><select class="in pick">${cands.map((k) => `<option value="${k.item_id}" ${best?.item_id === k.item_id ? "selected" : ""}>Check in ${esc(k.sku)} · ${esc(k.title || "")} (${k.score}%)</option>`).join("")}<option value="" ${best ? "" : "selected"}>New item (no logged order)</option></select></div>
      <div class="grid2"><div class="field"><label>Title</label><input class="in etitle" value="${esc(englishTitle(it))}"></div><div class="field"><label>Grade</label><input class="in egrade" value="${esc(it.grade || "")}"></div></div>
      <div class="grid3"><div class="field"><label>Paid each $</label><input class="in ecost num" inputmode="decimal" value="${cost != null && nq > 1 && !best ? Math.round(100 * cost / nq) / 100 : cost ?? ""}"></div><div class="field"><label>Qty</label><input class="in eqty" inputmode="numeric" value="${nq}"></div><div class="field"><label>Where</label><input class="in eloc" placeholder="box / binder" value="${esc(s.meta?.location || "")}"></div></div>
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
// Only what the person changed by hand on the review card. The price of a picked order fills itself in, so that isn't a change.
function typedIn(el) {
  const v = (c) => { const f = $("." + c, el), t = f?.value.trim(); return f && t && t !== f.defaultValue.trim() ? t : null; };
  const o = items.find((x) => x.id === $(".pick", el)?.value), cost = num(v("ecost")), full = o ? shares(o, 1)[0] : null, qty = num(v("eqty"));
  return { title: v("etitle"), grade: v("egrade"), cost: cost != null && cost !== full && cost !== Number(o?.cost) ? cost : null, qty: qty > 0 ? Math.round(qty) : null };
}
// The save itself is done: a problem here never loses the item, it only leaves a detail to fix.
async function fixSaved(s, picks, ids, send = picks) {
  try {
    const todo = afterSave({ reads: s.read?.items || [], picks, send, ids, before: items, meta: s.meta || {}, label: s.read?.label || {}, photoFor: (i) => itemPhoto(s.read.items[i], i, s)?.p.storage_path });
    const now = todo.some((t) => t.patch.attributes) ? await be.items(storeId) : [];
    await Promise.all(todo.map(({ id, patch }) => be.updateItem(id, patch.attributes ? { ...patch, attributes: { ...(now.find((x) => x.id === id)?.attributes || {}), ...patch.attributes } } : patch)));
  } catch (e) { console.error(e); toast("Logged, but a photo or a detail didn't save. Open the item to check it.", 6000); }
}
async function decide(s, yes) {
  const rc = $("#rc");
  if (!rc || rc.dataset.busy) return; rc.dataset.busy = "1";   // one tap, one save: a double tap used to log the whole box twice
  try {
    if (yes) {
      const its = s.read?.items || [], blocks = $$(".it[data-i]", rc), back = () => { delete rc.dataset.busy; rc.style.transform = ""; $$(".stamp", rc).forEach((x) => (x.style.opacity = 0)); };
      if (!blocks.length) { back(); return toast("Nothing to log yet. Tap Fix and say what it is."); }
      if (blocks.every((el) => $(".eskip", el)?.checked) && !confirm("Everything here is set to not log. Close this snap without adding anything?")) return back();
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
        typed: typedIn(el),
      }));
      const { send, shared } = planShared(picks, items);
      const ids = await be.acceptSnap(s.id, send); localStorage.removeItem(editKey(s.id));
      if (shared.length) try { await saveShared(shared, its, picks, ids); } catch (e) { console.error(e); toast("Logged, but the order's cost didn't finish splitting. Open the first one and check what you paid."); await new Promise((ok) => setTimeout(ok, 2500)); }
      await fixSaved(s, picks, ids, send);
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
  } catch (e) { toast(plainErr(e.message)); delete rc.dataset.busy; }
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
const ST_L = { order: ["Ordered", "var(--mute)"], shipped: ["Shipped", "var(--blue)"], delayed: ["Delayed", "var(--no)"], out_for_delivery: ["Out for delivery", "var(--warn)"], delivered: ["Delivered", "var(--yes)"] };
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
  if (t.today.length) L.push(line("var(--warn)", `<b>${t.today.length}</b> package${t.today.length > 1 ? "s" : ""} arriving today`));
  t.important.filter((s) => !t.today.includes(s)).slice(0, 2).forEach((s) => L.push(line("var(--no)", `Important: ${esc(merName(s))}${s.total ? " " + money(s.total) : ""} via ${esc((s.carrier || "").toUpperCase() || "carrier")}${s.signature ? " · signature" : ""}${s.when ? " · " + esc(s.when.slice(5)) : ""}`)));
  if (t.late.length) L.push(line("var(--no)", `<b>${t.late.length}</b> past their delivery date`));
  if (t.on_way.length) L.push(line("var(--blue)", `<b>${t.on_way.length}</b> on the way`));
  if (t.orders30) L.push(line(t.intaken30 < t.orders30 ? "var(--warn)" : "var(--yes)", `Last 30 days: <b>${t.orders30}</b> orders, <b>${t.intaken30}</b> through intake`));
  if (t.delivered_not_in.length) L.push(line("var(--no)", `<b>${t.delivered_not_in.length}</b> delivered but not intaken yet`));
  if (!L.length) L.push(line("var(--yes)", t.last_scan ? "No orders or packages found yet" : "Reading your email…"));
  box.innerHTML = `<div class="track" id="trkGo">${L.join("")}</div>`;
  $("#trkGo").onclick = trackerSheet;
}
async function trackerSheet() {
  const t = await loadTracker(true); if (!t) return;
  const f = { k: "on_way" };
  const tabs = [["on_way", "On the way", t.on_way], ["today", "Today", t.today], ["not_in", "Not intaken", t.delivered_not_in], ["all", "All", t.shipments]];
  const row = (s) => { const [l, c] = ST_L[s.status] || ["", "var(--mute)"];
    return `<div class="shiprow"><div class="m"><b>${esc(merName(s))}</b>${s.total ? " · " + money2(s.total) : ""}${s.seller ? " · " + esc(s.seller) : ""}
      <div>${s.order_nos[0] ? "Order " + esc(s.order_nos[0]) : ""}${s.tracking[0] ? (s.order_nos[0] ? " · " : "") + esc((s.carrier || "").toUpperCase()) + " " + esc(s.tracking[0]) : ""}</div>
      <div>${s.when && s.status !== "delivered" ? "Arrives " + esc(s.when) + " · " : ""}${s.status === "delivered" ? (s.intaken ? "✓ intaken" : s.logged ? "logged, not checked in" : "not in inventory yet") : s.logged ? "✓ logged" : "not logged yet"}</div></div>
      <span class="st" style="background:color-mix(in srgb,${c} 13%,transparent);color:${c}">${l}${s.late ? " · late" : ""}</span></div>`; };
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

let invMoreObs = null;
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
    <div class="stat"><div class="l">Paid</div><div class="v num cst">${money(paid)}</div></div>
    <div class="stat" title="Counts only items with both what you paid and a price"><div class="l">${gain >= 0 ? "Up" : "Down"}${both.length < inHand.length ? ` <small>on ${both.length}</small>` : ""}</div><div class="v ${gain >= 0 ? "val" : "under"} num">${both.length ? money(gain) : "—"}</div></div>`;
  } else
  $("#invStats").innerHTML = `
    <div class="stat"><div class="l">Cost</div><div class="v num cst">${money(sum(inHand, (i) => i.cost_total))}</div></div>
    ${(() => { // Profit only on sales with a cost: a sale with no cost entered would count as all profit.
      const costed = soldMonth.filter((i) => Number(i.cost) > 0 || Number(i.cost_total) > 0);
      if (!soldMonth.length) return `<div class="stat" title="Nothing marked sold this month yet. Mark an item sold from its page."><div class="l">Sales · mo</div><div class="v num" style="color:var(--mute)">—</div></div>`;
      if (!costed.length) return `<div class="stat" title="Add what you paid on these sales to see profit"><div class="l">Sold · mo</div><div class="v num">${soldMonth.length}</div></div>`;
      return `<div class="stat" title="This month's sales after fees and shipping, counting only sales with a cost entered"><div class="l">Profit · mo${costed.length < soldMonth.length ? ` <small>on ${costed.length}</small>` : ""}</div><div class="v num ${sum(costed, (i) => i.profit) < 0 ? "down" : "y"}">${money(sum(costed, (i) => i.profit))}</div></div>`; })()}`;
  // Home: one number, search, your photos. Everything else sits behind Tools.
  const seller = !isCollector(), empty = !items.some((i) => !i.owner), side = inv.plan === "seq" ? "Sequential sets" : inv.plan === "pc" ? "My collection" : "";
  $("#vTot").textContent = money(sum(inHand, (i) => (i.market || 0) * (i.qty || 1)));
  $("#invTitle").textContent = side || `${fmtN(inHand.length)} item${inHand.length === 1 ? "" : "s"} in your vault`;
  $("#vHead").classList.toggle("side", !!side); $("#invBack").hidden = !side; $("#vHead").hidden = $("#askLine").hidden = empty;
  { let f = $("#invFirst"); if (!f) { f = Object.assign(document.createElement("div"), { id: "invFirst", className: "empty first" }); $("#invBrowse").before(f); }
    f.hidden = !empty; if (!f.hidden) f.innerHTML = `<b>Start with one photo</b>Take a picture of something you own. The app names it, prices it and saves it here.<button class="btn" data-first>${ic("camera")}Snap your first item</button>${be.addItems ? `<button class="linkish" data-typein>No photo? Type it in</button><button class="linkish" data-bring>Already have a list? Bring it in</button>` : ""}`; }
  $("#invBrowse").hidden = empty; $("#invMain").classList.toggle("tools", !!inv.tools && !empty);
  $("#toolsBtn").setAttribute("aria-expanded", !!inv.tools); $("#toolsBtn").onclick = () => { inv.tools = !inv.tools; drawInv(); };
  $("#invBack").onclick = () => { Object.assign(inv, { status: "in_hand", cat: "all", plan: "all" }); drawInv(); window.scrollTo({ top: 0 }); };
  const tools = $("#invHub"), openList = (status, plan = "all") => { Object.assign(inv, { tools: false, status, plan, cat: "all" }); drawInv(); window.scrollTo({ top: 0 }); };
  const tool = (id, show = true) => {
    const el = $("#" + id) || Object.assign(document.createElement("button"), { id, hidden: true });
    el.className = "hubt"; if (el.parentNode !== tools) tools.append(el);
    el.hidden = !show; return el;
  };
  const face = (el, icn, label, sub) => { el.innerHTML = `<span class="hi">${ic(icn)}</span><b>${label}</b><small class="num">${sub}</small>`; };
  // The first four are the big color buttons in the Bold look.
  if (!seller) ["goLine", "wOpen", "mvLine", "pcLine"].forEach((k) => { if ($("#" + k)) $("#" + k).hidden = true; });   // left over from the seller side
  if (seller) {
    const go = tool("goLine", can("shows")), wh = tool("wOpen", can("wheel")), live = shows.find((x) => x.status === "live");
    face(go, "live", live ? "You're live" : "Go live", esc(live?.name || "Shows and stream")); go.onclick = () => show("shows");
    face(wh, "wheel", "Wheel", "Spots, prizes, profit"); wh.onclick = () => openWheel();
  }
  const way = items.filter((i) => !i.owner && i.status === "in_transit"), way$ = tool("wayLine", way.length > 0);
  face(way$, "truck", "On the way", `${way.length} item${way.length === 1 ? "" : "s"}`); way$.onclick = () => openList("in_transit");
  const td = tool("tdLine", inHand.length > 0); face(td, "swap", "Trade check", "Is it a fair trade?"); td.onclick = tradeSheet;
  $("#askLine").onclick = () => openAsk();
  // Free check-up (no AI): duplicates, missing photos/prices/certs/cost on what's in hand.
  const cu = checkup(items.filter((i) => !i.owner && i.status === "in_hand")), cuG = cu.groups.filter((g) => g.items.length);
  const cuLine = tool("cuLine", !!cu.total); face(cuLine, "check", "Fix up", `${fmtN(cu.total)} thing${cu.total > 1 ? "s" : ""} to check`);
  cuLine.title = cuG.map((g) => `${g.items.length} ${g.short}`).join(" · "); cuLine.onclick = () => openCheckup(cu);
  const sq = items.filter((i) => i.seq), sqN = new Set(sq.map((i) => i.seq.ids[0])).size, sqLine = tool("sqLine", sqN > 0);
  if (sqN) face(sqLine, "link", "Sequential", `${sqN} set${sqN > 1 ? "s" : ""}, ${sq.length} slabs`);
  sqLine.onclick = () => openList("all", "seq");
  if (be.gradePicks) { const gp = tool("gpLine"); face(gp, "cards", "Grade picks", "Worth sending in"); gp.onclick = openGradePicks; }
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
  if (empty) return;
  const nf = (inv.cat !== "all") + (inv.plan !== "all"), filt = $("#invFilt");
  if (nf && inv.plan !== "seq") $("#invMore").hidden = false;   // never hide a filter that is on
  filt.classList.toggle("on", !!nf); filt.lastChild.textContent = nf ? ` Filter ${nf}` : " Filter";
  const vw = $("#invView"), grid = localStorage.getItem("vi_view") !== "list"; vw.innerHTML = ic(grid ? "rows" : "grid"); vw.setAttribute("aria-label", grid ? "Show as a list" : "Show as photos"); vw.title = vw.getAttribute("aria-label");
  vw.onclick = () => { localStorage.setItem("vi_view", grid ? "list" : "grid"); drawInv(); };
  const asGrid = grid && inv.plan !== "seq", one = asGrid ? cardHtml : rowHtml; $("#invList").className = asGrid ? "wall" : "list";
  filt.onclick = () => { const m = $("#invMore"); if (nf) { inv.cat = "all"; inv.plan = "all"; m.hidden = true; drawInv(); } else m.hidden = !m.hidden; };
  // Your count first; items you hold for someone else show as "+N" so this matches the totals above.
  const inK = (k) => items.filter((i) => k === "all" || i.status === k);
  const counts = Object.fromEntries(STATUS.map(([k]) => { const all = inK(k), oth = all.filter((i) => i.owner).length; return [k, [all.length - oth, oth]]; }));
  $("#invStatus").innerHTML = STATUS.filter(([k]) => k === inv.status || k === "in_hand" || k === "all" || counts[k][0] + counts[k][1]).map(([k, l]) => { const [own, oth] = counts[k];
    return `<button class="chip ${inv.status === k ? "on" : ""}" data-k="${k}">${l} <span style="opacity:.6">${own}</span>${oth ? `<small class="othn" title="${oth} held for someone else, not in your totals">+${oth}</small>` : ""}</button>`; }).join("");
  $$("#invStatus .chip").forEach((c) => (c.onclick = () => { inv.status = c.dataset.k; drawInv(); }));
  const present = [...new Set(items.map((i) => i.category))];
  $("#invCats").innerHTML = [`<button class="chip ${inv.cat === "all" ? "on" : ""}" data-k="all">All types</button>`, ...present.map((k) => `<button class="chip ${inv.cat === k ? "on" : ""}" data-k="${k}">${CAT[k]?.l || k}</button>`)].join("");
  $$("#invCats .chip").forEach((c) => (c.onclick = () => { inv.cat = c.dataset.k; drawInv(); }));
  const ours = items.filter((i) => !i.owner && i.status === "in_hand");
  const pc = Object.fromEntries(W.PLANS.map(([k]) => [k, ours.filter((i) => W.planOf(i).plan === k).length]));
  $("#invPlan").innerHTML = [`<button class="chip ${inv.plan === "all" ? "on" : ""}" data-k="all">All plans</button>`, ...W.PLANS.map(([k, l]) => `<button class="chip ${inv.plan === k ? "on" : ""}" data-k="${k}">${l} <span style="opacity:.6">${pc[k]}</span></button>`)].join("");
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
  // Big vaults: 100 rows at a time, the next ones as you scroll near the end. After an edit, as many as were already showing.
  const view = [inv.status, inv.cat, inv.plan, inv.sort, q].join("|"); if (inv.viewKey !== view) { inv.viewKey = view; inv.shown = 100; }
  invMoreObs?.disconnect();
  $("#invList").innerHTML = rows.length ? (inv.plan === "seq" ? seqHtml(rows) : sorted.slice(0, inv.shown).map(one).join("")) : q ? `<div class="empty">${ic("grid")}<b>Nothing matches "${esc(inv.q.trim())}"</b>Try fewer words, or check the status and plan filters above.</div>` : inv.plan === "pc" ? `<div class="empty">${ic("grid")}<b>Nothing in My collection yet</b>Open an item and set its plan to My collection to keep it out of wheels and sales.<button class="chip wsm" id="invClear" style="margin-top:8px">Show everything</button></div>`
    : inv.plan !== "all" || inv.cat !== "all" || inv.status !== "in_hand" ? `<div class="empty">${ic("grid")}<b>Nothing with these filters</b>${esc([inv.status !== "in_hand" ? inv.status.replace("_", " ") : "", inv.cat !== "all" ? inv.cat.replace(/_/g, " ") : "", inv.plan !== "all" ? `${inv.plan} plan` : ""].filter(Boolean).join(" · "))}<button class="chip wsm" id="invClear" style="margin-top:8px">Show everything</button></div>`
    : `<div class="empty">${ic("grid")}<b>Nothing here yet</b>${items.some((i) => !i.owner) ? "Nothing in this list right now." : `Take a photo of something you own. The app names it, prices it and saves it here.<button class="btn" data-first style="width:auto;margin:14px auto 0;padding:12px 22px">${ic("camera")}Snap your first item</button>`}</div>`;
  $("#invClear")?.addEventListener("click", () => { inv.plan = "all"; inv.cat = "all"; inv.status = "in_hand"; drawInv(); });
  $("#invList").onclick = (e) => { const r = e.target.closest(".row,.vcard"); if (r) itemSheet(r.dataset.id); };
  if (inv.plan !== "seq" && sorted.length > inv.shown) {
    const m = Object.assign(document.createElement("button"), { className: "btn ghost", id: "invNext" });
    const label = () => (m.textContent = `Show more (${fmtN(sorted.length - inv.shown)} left)`), next = () => { if (!m.isConnected) return; const from = inv.shown; inv.shown += 100; m.insertAdjacentHTML("beforebegin", sorted.slice(from, inv.shown).map(one).join("")); if (inv.shown >= sorted.length) { invMoreObs?.disconnect(); m.remove(); } else label(); };
    label(); m.onclick = (e) => { e.stopPropagation(); next(); }; $("#invList").append(m);
    invMoreObs = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { next(); if (m.isConnected) { invMoreObs.unobserve(m); invMoreObs.observe(m); } } }, { rootMargin: "900px" }); invMoreObs.observe(m);
  }
}
let invT; $("#invQ").oninput = (e) => { inv.q = e.target.value; clearTimeout(invT); if (items.length < 800) return drawInv(); invT = setTimeout(drawInv, 120); };   // a big list waits for a short pause in the typing
// A plan you set shows solid; the app's suggestion shows with a "?" until you confirm or change it.
function planTag(i) { if (isCollector() || i.owner || !["in_hand", "listed"].includes(i.status)) return ""; const p = W.planOf(i); return `<span class="tag ${p.set ? "plan" : "plan sug"}" title="${esc(p.why)}">${W.PLANS.find((x) => x[0] === p.plan)[1]}${p.set ? "" : "?"}</span>`; }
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
// A card on the photo wall: picture, name, grade, what it's worth. Cost and the rest live in the list view and on the item itself.
function cardHtml(i) {
  const pic = picOf(i), qty = Math.max(Number(i.qty) || 1, 1), v = i.status === "sold" ? i.sold_price : i.market == null ? null : i.market * qty;
  const flag = i.status === "in_transit" ? "On the way" : i.status === "listed" ? "Listed" : i.status === "sold" ? "Sold" : i.owner ? `${i.owner}'s` : heldIn(i.id) ? "In a show" : "";
  return `<button class="vcard" data-id="${i.id}"><span class="vpic${pic && pic !== urls[firstPhoto(i)] ? " stock" : ""}">${pic ? `<img loading="lazy" decoding="async" src="${esc(pic)}" alt="">` : `<i>${esc((i.title || "?").replace(/[^A-Za-z0-9 ]/g, "").trim().slice(0, 1).toUpperCase() || "?")}</i><small>No photo</small>`}${flag ? `<em>${esc(flag)}</em>` : ""}</span>
    <b>${esc(i.title || "Untitled")}${qty > 1 ? ` <span class="qtyb">×${qty}</span>` : ""}</b><span class="vline"><span>${esc([i.grader, i.grade].filter(Boolean).join(" ") || i.set_name || i.brand || CAT[i.category]?.l || "")}</span><b class="num">${v == null ? "No price" : money(v)}</b></span></button>`;
}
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
  if (!["tcg", "sports_cards", "non_sports_cards", "comics", "video_games", "coins"].includes(i.category) || ["sealed", "pack", "lot", "binder"].includes(i.type) || W.isBox(i)) return;   // a sealed box has no grades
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
  const ATTR_HIDE = new Set(["plan", "img_official", "img_src", "price_locked", "market_src", "comps", "legacy_id", "cost_src", "owner", "img_none_at", "coin_check", "import_line"]);
  const ATTR_LABEL = { centering_front: "Centering, front", centering_back: "Centering, back", plan_why: "Plan note", plan_note: "Plan note", ppb: "Packs per box", pack_count: "Packs per box", cost_currency: "Paid in", cost_original: "Paid (original currency)", fx_rate: "Exchange rate", fx_date: "Exchange rate date", cost_jpy: "Paid (¥)", fx_jpy_usd: "¥ to $ rate", slip_price_jpy: "Slip price (¥)", order_no: "Order #", seller_sticker: "Seller sticker", whatnot_listing: "Whatnot listing" };
  const attrs = Object.entries(i.attributes || {}).filter(([k]) => !ATTR_HIDE.has(k) && !k.startsWith("_"))
    .map(([k, v]) => [ATTR_LABEL[k] || k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()), v]);
  // Top of the page: the picture, what it is, what it's worth, then the two things you do with it. Everything else is below.
  const sold = i.status === "sold", noCost = !(Number(i.cost) > 0), pc = priceConfidence(i), up = sold ? i.profit : i.upside, unknownUp = !sold && ((i.worth_lifted && i.comp_market == null) || noCost);
  openSheet(`${picOf(i) ? `<div class="ihero"><img class="hero" src="${esc(picOf(i))}" alt=""></div>` : ""}${i.attributes?.img_official && firstPhoto(i) && urls[firstPhoto(i)] && picOf(i) !== urls[firstPhoto(i)] ? `<div style="display:flex;gap:8px;align-items:center;margin:10px 0 0;font-size:13px;color:var(--mute)"><img src="${esc(urls[firstPhoto(i)])}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:8px"> Your photo. Clean picture from ${esc(i.attributes.img_official.source)}</div>` : ""}
    <div class="ititle"><h3>${esc(i.title || "Untitled")}</h3><b class="num">${i.market == null ? "" : money(i.market)}</b></div>
    <div class="isub"><span>${esc([[i.grader, i.grade].filter(Boolean).join(" "), i.set_name || CAT[i.category]?.l || i.category].filter(Boolean).join(", "))}</span><span>${i.market == null ? "" : `est. ${(i.qty || 1) > 1 ? "each" : "value"}`}</span></div>
    <div class="inum">${noCost ? "" : `<span>Paid <b class="num cst">${money2(i.cost)}</b></span>`}${unknownUp ? "" : `<span title="After what you paid">${sold ? "Profit" : up < 0 ? "Under cost" : "Upside"} <b class="num ${(up ?? 0) >= 0 ? "val" : "under"}">${money(up)}</b></span>`}${pc.level ? `<span class="pconf ${pc.level}" title="How much to trust this price">● ${esc(pc.label)}${["thin", "guess"].includes(pc.level) ? ` · <a class="pcsold" target="_blank" rel="noopener" href="https://www.ebay.com/sch/i.html?_nkw=${enc(searchQ(i))}&LH_Sold=1&LH_Complete=1">check solds</a>` : ""}</span>` : be.updateItem && !i.owner && !sold && !(i.type === "slab" && !i.grade) ? `<button class="wset" id="itWorth">Type what it's worth</button>` : ""}</div>
    ${noCost && !sold && !i.owner ? `<div id="paidQ" style="display:flex;align-items:center;gap:8px;margin:6px 0 4px;font-size:14.5px;color:var(--mute)">What did you pay${(i.qty || 1) > 1 ? ` for all ${i.qty}` : ""}? <input id="paidIn" class="cuin" inputmode="decimal" enterkeyhint="done" placeholder="$" aria-label="What you paid" style="width:90px"></div>` : ""}
    <div class="iact">${!sold ? `<button class="btn" id="aSold">Mark sold</button><button class="btn sec seller-only" id="aShow">Add to show</button>` : ""}${["sold", "listed", "cancelled", "returned"].includes(i.status) ? `<button class="btn sec" id="aBack">${sold ? "Undo sale" : i.status === "listed" ? "Not listed" : "Put it back"}</button>` : ""}${i.status === "in_transit" ? `<button class="btn sec" id="aIn">It's here</button>` : ""}</div>
    ${i.seq ? `<div class="seqbox"><b>Sequential ${esc(i.grader || "")}${i.seq.tens?.length === i.seq.ids.length ? " 10s" : ""} · ${setWord(i.seq.ids.length)}</b>
      <div>Certs ${esc(i.seq.certs[0])}–${esc(i.seq.certs[i.seq.certs.length - 1].slice(-3))}. ${i.seq.tens ? "Back-to-back 10s are rare, so sell them together." : "Keep them together."}${i.seq.worth ? ` Singles add up to <b>${money2(i.seq.worth)}</b>${i.seq.paid ? `, you paid <b>${money2(i.seq.paid)}</b>` : ""}. No extra is added for the set.` : ""}</div>
      <div class="seqgo">${okBtn(i)}${i.seq.ids.filter((x) => x !== i.id).map((x) => items.find((y) => y.id === x)).filter(Boolean).map((y) => `<button class="chip" data-seq="${y.id}">Open ${esc(y.sku || y.title)}</button>`).join("")}</div></div>` : ""}
    ${i.attributes?.merge_prev ? `<div class="sub" style="margin-top:10px">Merged from ${(i.attributes.merged_from || []).length + 1} rows. <button class="btn small ghost" id="unMerge" style="width:auto;display:inline-block;margin:0 0 0 6px;padding:5px 10px">Unmerge</button></div>` : ""}
    ${!i.owner && i.status !== "sold" ? (() => { const p = W.planOf(i); return `<div class="sec-t seller-only" style="margin-top:14px">Plan <span style="text-transform:none;letter-spacing:0;font-weight:600;color:var(--dim)">· ${p.set ? "set by you" : "suggested: " + esc(p.why)}</span></div>
      <div class="chips seller-only" id="aPlan">${W.PLANS.map(([k, l]) => `<button class="chip ${p.plan === k ? "on" : ""}" data-k="${k}">${l}</button>`).join("")}</div>`; })() : ""}
    ${i.worth_lifted ? `<div class="note" style="text-align:left">${i.comp_market == null ? `No sales price found yet, so this shows the least it's worth: ${esc(i.worth_why)}. Refresh the price or type a value.` : `Comps ${money2(i.comp_market)} · worth floor: ${esc(i.worth_why)}`}</div>` : ""}
    ${priceCheckBox(i)}
    <div id="aGrades"></div>
    ${c?.melt ? `<div class="note" style="text-align:left">Melt value <b class="num">${money2(c.melt.value)}</b> · ${esc(c.melt.source)}</div>` : ""}
    ${i.pop ? `<div class="panel"><h4>Population <span>${esc(i.pop.source)}</span></h4><div class="kv"><span>Graded ${esc(i.grade || "")}</span><b>${fmtN(i.pop.total)}</b></div><div class="kv"><span>Graded higher</span><b>${fmtN(i.pop.higher)}</b></div></div>` : ""}
    ${c ? `<div class="panel"><h4>Comps <span>${esc(c.source || "")}</span></h4><div class="kv"><span>Market${c.grade_label ? " (" + esc(c.grade_label) + ")" : ""}</span><b class="${valC(c.market, i.cost)}">${money(c.market)}</b></div>${c.low != null ? `<div class="kv"><span>Range</span><b>${money(c.low)} – ${money(c.high)}</b></div>` : ""}${c.live ? `<div class="kv"><span>Live on eBay</span><b>${c.live.count} from ${money(c.live.from)}</b></div>` : ""}</div>` : ""}
    ${c || i.market != null ? `<div class="est">Estimated price. Always double-check it yourself before you buy or sell.</div>` : ""}
    ${be.refreshPrices && !i.owner && !i.price_locked && i.status !== "sold" && !(i.type === "slab" && !i.grade) ? `<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><button class="chip" data-refresh-price="${i.id}">↻ Refresh price</button>${c?.at ? `<small style="color:var(--dim)">checked ${Math.max(0, Math.floor((Date.now() - Date.parse(c.at)) / 864e5))}d ago</small>` : ""}</div>` : ""}
    <dl class="dl">
      ${[["Status", STATUS.find((x) => x[0] === i.status)?.[1] || i.status], ["Cert", i.cert], ["SKU", i.sku], ["Type", CAT[i.category]?.l || i.category], ["Set / series", i.set_name], ["Number", i.card_number], ["Brand", i.brand], ["Year", i.year], ["Variant", i.variant], ["Language", i.language], ["Condition", i.condition], ["Size", i.size], ["UPC", i.upc],
         ["Paid", Number(i.cost) > 0 ? money2(i.cost) + (i.qty > 1 ? ` × ${i.qty}` : "") : "not entered"], ["Bought on", SRC[i.source] || i.source], ["Location", i.location], ["Received", i.received_at ? niceDay(i.received_at) : null],
         ["Listed", i.list_price != null ? money2(i.list_price) + " on " + (SELL_ON.find((x) => x[0] === i.listed_on)?.[1] || i.listed_on || "") : null],
         ["Sold", i.sold_price != null ? money2(i.sold_price) + " on " + (SELL_ON.find((x) => x[0] === i.sold_on)?.[1] || i.sold_on || "") : null], ["Fees + ship", i.fees || i.ship_cost ? money2((i.fees || 0) + (i.ship_cost || 0)) : null],
         ...attrs].filter(([, v]) => v != null && v !== "" && typeof v !== "object").map(([k, v]) => `<dt>${esc(k)}</dt><dd${k === "Paid" && Number(i.cost) > 0 ? ` class="cst"` : ""}>${esc(v)}</dd>`).join("")}
    </dl>
    <div class="grid2" style="margin-top:8px">
      ${!i.owner ? `<button class="btn sec small" id="aEdit">Edit</button>` : ""}
      ${!sold ? `<button class="btn sec small" id="aList">${i.status === "listed" ? "Edit listing" : "Mark listed"}</button>${be.market ? `<button class="btn sec small" id="aMarket">List on Market</button>` : ""}` : ""}
      <button class="btn sec small" id="aCopy">Copy title</button>
      ${sameOrder(items, i).length > 1 ? `<button class="btn sec small seller-only" id="aSplit">Split box cost</button>` : ""}
      ${!i.grader && i.type === "raw" && ["tcg", "sports_cards", "non_sports_cards"].includes(i.category) ? `<button class="btn sec small" id="aCen">Check centering</button>` : ""}
      <button class="btn sec small" id="aLoc">Location</button>
      ${i.grader && certHunt(i.cert).length ? `<button class="btn sec small" id="aHunt">Find cert online</button>` : ""}
      ${["coins", "currency", "bullion"].includes(i.category) && be.coinCheck ? `<button class="btn sec small" id="aCoin">Old coin check${i.attributes?.coin_check?.ai ? " ✓" : ""}</button>` : ""}
      ${W.isBox(i) ? `<button class="btn sec small" id="aPpb">Packs/box${W.packsPerBox(i) ? " " + W.packsPerBox(i) : ""}</button>` : ""}
    </div>`, (r) => {
    $("#aSold", r)?.addEventListener("click", () => sellSheet(i));
    $("#aEdit", r)?.addEventListener("click", () => editSheet(i)); $("#itWorth", r)?.addEventListener("click", () => editSheet(i, "market"));
    $("#aBack", r)?.addEventListener("click", async (e) => {
      if (i.status === "sold" && !confirm(`Undo this sale? The ${money2(i.sold_price)} comes off your sales and it goes back to In hand.`)) return;
      e.target.disabled = true;
      try {
        await putBack(i);
        await refresh(); itemSheet(i.id); toast("Back in hand ✓");
      } catch (x) { e.target.disabled = false; toast(plainErr(x.message)); }
    });
    $("#aSplit", r)?.addEventListener("click", () => splitSheet(i));
    $("#aHunt", r)?.addEventListener("click", () => huntSheet(i));
    $("#aList", r)?.addEventListener("click", () => listSheet(i));
    $("#aMarket", r)?.addEventListener("click", () => listOnMarket(i, mkCtx()));
    $("#aShow", r)?.addEventListener("click", () => pickShowFor([i.id]));
    gradePanel(i, $("#aGrades", r));
    // Your own photo only: the clean catalog picture says nothing about your copy.
    $("#aCen", r)?.addEventListener("click", () => centerSheet({ openSheet, $, $$, ic, toast }, { src: firstPhoto(i) && urls[firstPhoto(i)], onSave: async (t, back) => { await be.updateItem(i.id, { attributes: { ...(items.find((x) => x.id === i.id)?.attributes || {}), [back ? "centering_back" : "centering_front"]: t } }); await refresh(); itemSheet(i.id); toast("Centering saved"); } }));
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
    $("#aLoc", r).onclick = async () => { const v = prompt("Where is it? (box, binder, shelf)", i.location || ""); if (v === null) return; try { await be.updateItem(i.id, { location: v }); await refresh(); itemSheet(i.id); } catch (x) { toast(plainErr(x.message)); } };
    $("#aPpb", r)?.addEventListener("click", async () => {
      const v = prompt(`Packs in one box (${W.BOX_PRESETS.map(([l, n]) => l + " " + n).join(", ")})`, W.packsPerBox(i) || ""); if (v === null) return;
      const n = Math.round(num(v)); if (!(n > 0)) return toast("Enter a number of packs");
      await be.updateItem(i.id, { attributes: { ...(i.attributes || {}), packs_per_box: n } }); await refresh(); itemSheet(i.id);
    });
    $("#unMerge", r)?.addEventListener("click", async () => {
      const u = planUnmerge(i, mergedItems); if (!u) return toast("Some of these already sold or went in a wheel, so they can't be split back up", 6000);
      if (!confirm(`Split this back into ${u.extras.length + 1} rows, each with its own cost?`)) return;
      try { await be.updateItem(u.keep.id, u.keep.patch); for (const x of u.extras) await be.updateItem(x.id, x.patch); toast("Unmerged"); await refresh(); itemSheet(i.id); }
      catch (e) { toast(e.message); }
    });
    $("#aIn", r)?.addEventListener("click", async () => { await be.updateItem(i.id, { status: "in_hand", received_at: new Date().toISOString().slice(0, 10) }); await refresh(); itemSheet(i.id); });
  });
}
// Who can open this store: invite by email, take someone off, or leave.
const SEATS = 5, ROLE = { owner: "Owner", admin: "Admin", staff: "Staff" };
async function teamSheet() {
  let t; try { t = await be.team(storeId); } catch (e) { return toast(plainErr(e.message)); }
  const mine = t.people.find((p) => p.me)?.role || "staff", boss = mine !== "staff", used = t.people.length + t.waiting.filter((w) => !w.late).length, full = used >= SEATS;
  const row = (name, sub, btn) => `<div class="shiprow"><div class="m"><b>${esc(name)}</b><div>${esc(sub)}</div></div>${btn || ""}</div>`;
  openSheet(`<h3>Team</h3><div class="cpnote">${used} of ${SEATS} logins used. Everyone here sees this whole store, including what you paid. Staff can add and edit; only the owner and admins can invite people or delete things.</div>
    ${t.people.map((p) => row(p.me ? "You" : p.email || "Team member", [ROLE[p.role] || p.role, p.me && p.email].filter(Boolean).join(" · "), p.me ? (p.role === "owner" ? "" : `<button class="chip" data-off="${esc(p.user_id)}" data-me="1">Leave</button>`) : boss && p.role !== "owner" ? `<button class="chip" data-off="${esc(p.user_id)}">Remove</button>` : "")).join("")}
    ${t.waiting.map((w) => row(w.email, `${ROLE[w.role] || w.role} · ${w.late ? "invite ran out, cancel it and send a new one" : "invited, hasn't signed in yet"}`, boss ? `<button class="chip" data-cancel="${esc(w.id)}">Cancel</button>` : "")).join("")}
    ${!boss ? "" : full ? `<div class="note">All ${SEATS} logins are used. Remove one to invite someone else.</div>` : `<div class="field" style="margin-top:12px"><label for="tmE">Invite by email</label><input class="in" id="tmE" type="email" autocapitalize="none" autocomplete="off" placeholder="name@email.com"></div>
      <div class="chips" id="tmR"><button class="chip on" data-k="staff">Staff</button><button class="chip" data-k="admin">Admin</button></div>
      <button class="btn" id="tmGo">Send invite</button><div class="cpnote">They get an email with a sign-in link. No password needed.</div>`}`, (r) => {
    let role = "staff"; const run = async (b, f, done) => { b.disabled = true; try { await f(); toast(done); teamSheet(); } catch (e) { b.disabled = false; toast(plainErr(e.message), 5000); } };
    $$("#tmR .chip", r).forEach((b) => (b.onclick = () => { role = b.dataset.k; $$("#tmR .chip", r).forEach((x) => x.classList.toggle("on", x === b)); }));
    $("#tmGo", r)?.addEventListener("click", (e) => { const m = $("#tmE", r).value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return toast("Type their email"); if (t.people.some((p) => p.email?.toLowerCase() === m)) return toast("They're already on the team"); run(e.target, () => be.invite(storeId, m, role), "Invite sent ✓"); });
    $$("[data-cancel]", r).forEach((b) => (b.onclick = () => run(b, () => be.cancelInvite(b.dataset.cancel), "Invite cancelled")));
    $$("[data-off]", r).forEach((b) => (b.onclick = () => { const me = b.dataset.me; if (!confirm(me ? "Leave this store? You'd need a new invite to come back." : "Take this person off your team? They lose access right away.")) return;
      if (!me) return run(b, () => be.removeMember(storeId, b.dataset.off), "Removed"); b.disabled = true; be.removeMember(storeId, b.dataset.off).then(() => { closeSheet(); boot(); }, (e) => { b.disabled = false; toast(plainErr(e.message)); }); }));
  });
}
// Undo a sale or a listing: back to In hand, and off any show that says it sold.
const sameSale = (si, i) => si.sold_price != null && Number(si.sold_price) === Number(i.sold_price);   // an earlier wheel may have sold some of the same item
async function putBack(i) {
  const w = i.status === "sold" && sales().list().find((x) => x.id === i.id);   // a sale still waiting on this phone
  if (w && !w.clash && !w.undo) { w.maybe ? sales().mark(i.id, { undo: true, undoAt: Date.now() }) : sales().drop(i.id); drawSaleBar(); sendWaiting(); return i; } if (w?.clash) sales().drop(i.id);
  if (i.status === "sold") for (const sh of shows) if ((sh.show_items || []).some((x) => x.item_id === i.id && sameSale(x, i))) await be.updateShowItem(sh.id, i.id, { sold_price: null, buyer: null });
  return be.updateItem(i.id, { status: "in_hand", ...(i.status === "sold" ? { sold_price: null, sold_on: null, sold_at: null, fees: null, ship_cost: null } : i.status === "listed" ? { list_price: null, listed_on: null } : {}) });
}
// Add something without a photo. The next one keeps the set, year, kind, grading company and where it goes, so a stack from one set is quick.
function typeIn(keep = {}, count = 0, note = "") { if (!be.addItems) return toast("Only in the online app");
  const f = (k, l, x = "") => `<div class="field"${k === "title" ? ` style="grid-column:1/-1"` : ""}><label for="ti_${k}">${l}</label><input class="in${/num/.test(x) ? " num" : ""}" id="ti_${k}" ${/num/.test(x) ? `inputmode="decimal"` : `maxlength="200"`} autocomplete="off" value="${esc(keep[k] ?? "")}"></div>`;
  openSheet(`<h3>Type it in</h3><div class="cpnote" id="tiM" role="status">${esc(note) || "No photo and no scan used."}</div><form id="tiF"><div class="grid2">
      ${f("title", "Name")}${f("card_number", "Number")}${f("set_name", "Set / series")}${f("year", "Year")}
      <div class="field"><label for="ti_category">Kind</label><select class="in" id="ti_category">${CATS.map(([k, l]) => `<option value="${k}" ${k === (keep.category || "") ? "selected" : ""}>${esc(k ? l : "Figure it out")}</option>`).join("")}</select></div>
      ${f("grader", "Grading company")}${f("grade", "Grade")}${f("cert", "Cert number")}${f("condition", "Condition (not graded)")}${f("cost", "Paid each $", "num")}${f("market", "Worth each $", "num")}${f("qty", "How many", "num")}${f("location", "Where it is")}</div>
    <button class="btn">Save and add another</button></form><button class="btn ghost" id="tiX">${count ? `Done, ${count} added` : "Close"}</button>`, (r) => {
    const v = (k) => $("#ti_" + k, r).value.trim(), K = ["title", "card_number", "set_name", "year", "grader", "grade", "cert", "condition", "cost", "market", "qty", "location"];
    if (count) $("#ti_title", r).focus(); $("#tiX", r).onclick = () => closeSheet();
    $("#tiF", r).onsubmit = async (e) => {
      e.preventDefault(); const go = $("#tiF .btn", r); if (go.disabled) return; if (!v("title")) return toast("It needs a name");
      for (const [k, l] of [["cost", "Paid"], ["market", "Worth"], ["qty", "How many"]]) if (v(k) && !(num(v(k)) >= (k === "qty" ? 1 : 0))) return toast(`${l}: type a number`);
      const cd = v("cert").replace(/\D/g, ""), twin = cd.length > 4 && [...(keep.just || []), ...items].find((i) => String(i.cert || "").replace(/\D/g, "") === cd && !["sold", "cancelled", "merged"].includes(i.status)); if (twin && !confirm(`That cert number is already on ${twin.title}. Add it anyway?`)) return;
      const it = IL.toItems({ rows: [K.map(v)] }, Object.fromEntries(K.map((k, n) => [k, n]))).items[0]; if (!it) return toast("Check the name and how many");
      Object.assign(it, { attributes: {}, received_at: new Date().toISOString().slice(0, 10), market_src: it.market ? "You typed it" : null }, $("#ti_category", r).value ? { category: $("#ti_category", r).value } : {});
      go.disabled = true;
      try { await be.addItems(storeId, [it]); } catch (x) { go.disabled = false; return toast("Not saved: " + plainErr(x.message), 6000); }
      navigator.vibrate?.(20); typeIn({ set_name: v("set_name"), year: v("year"), grader: v("grader"), location: v("location"), category: $("#ti_category", r).value, just: [...(keep.just || []), { title: it.title, cert: it.cert }] }, count + 1, `${it.title} saved ✓ Set details kept for the next one.`);
    };
  }, { onClose: () => count && refresh() });
}
// Trade check: your side, their side, who's ahead. Then write it down: yours leave, theirs come in.
let trade = null;   // also kept on this device, so closing the app half way loses nothing
const TRK = () => "vd_trade_" + storeId, keepTrade = () => { try { trade ? localStorage.setItem(TRK(), JSON.stringify({ ...trade, at: Date.now(), sid: storeId })) : localStorage.removeItem(TRK()); } catch { /* full: it lasts until the app closes */ } };
const lastTrade = () => { try { const t = JSON.parse(localStorage.getItem(TRK())); return t && (t.plan || Date.now() - t.at < 1728e5) ? t : null; } catch { return null; } };
function tradeSheet() {
  if (trade?.sid && trade.sid !== storeId) trade = null;
  const T = (trade ||= lastTrade() || { give: [], get: [], cashOut: "", cashIn: "" }); T.sid = storeId; if (itemsOf !== storeId) { trade = null; return toast("Your items are still loading. Try again in a moment."); } const gone = (x) => !items.some((i) => i.id === x.id && i.status !== "sold"); if (T.plan) T.give.forEach((x) => { if (gone(x)) x.done = true; }); else T.give = T.give.filter((x) => !gone(x));
  const begun = () => !!T.plan;   // part way through, one that already left counts as recorded: the prices are matched up by place
  const worth = (i) => (i.market > 0 ? +(i.market * (i.qty || 1)).toFixed(2) : "");
  // Their cards you already price checked are one tap away.
  const seen = snaps.filter((s) => s.mode === "check" && !/GRADE HUNT/.test(s.hint || "") && Date.now() - Date.parse(s.created_at) < 864e5).flatMap((s) => (s.read?.items || []).filter((x) => x.title).map((x, k) => ({ key: s.id + k, name: [x.title, x.grader, x.grade].filter(Boolean).join(" "), value: x.comps?.market || "", read: x }))).slice(-12).reverse();
  openSheet(`<h3>Trade check</h3>
    <div class="sec-t">You give</div><div id="tdG"></div><input class="in" id="tdQ" type="search" placeholder="Search your items" aria-label="Search your items" autocomplete="off"><div id="tdF"></div>
    <div class="sec-t">You get</div><div id="tdT"></div><form class="lpform tdform" id="tdA"><input class="in" id="tdN" placeholder="Their card" aria-label="Their card" autocomplete="off"><input class="in num" id="tdV" inputmode="decimal" placeholder="Worth $" aria-label="What it's worth"><button class="btn">Add</button></form><div class="chips lpp" id="tdS"></div>
    <div class="grid2"><div class="field"><label for="tdO">Cash you add</label><input class="in num" id="tdO" inputmode="decimal" placeholder="$0" value="${esc(T.cashOut)}"></div><div class="field"><label for="tdI">Cash you get</label><input class="in num" id="tdI" inputmode="decimal" placeholder="$0" value="${esc(T.cashIn)}"></div></div>
    <div id="tdR" role="status"></div><button class="btn" id="tdGo">Record this trade</button><button class="btn ghost" id="tdX">Start over</button><div class="cpnote">Values are estimates. Double-check them, and check their slab's cert before you shake on it.</div>`, (r) => {
    const cash = () => ({ cashOut: num(T.cashOut) || 0, cashIn: num(T.cashIn) || 0 });
    const calc = () => { if (trade === T) keepTrade();
      const m = tradeMath({ give: T.give, get: T.get, ...cash() }), say = m.unknown ? `${m.unknown} ${m.unknown > 1 ? "have" : "has"} no value yet` : { even: "Even trade", up: `You're up ${money2(m.diff)}`, down: `You're short ${money2(-m.diff)}`, "": "" }[m.verdict];
      $("#tdR", r).innerHTML = m.verdict || m.unknown ? `<div class="tdres ${m.unknown ? "" : m.verdict}"><b>${say}</b><span>You give ${money2(m.give)} · you get ${money2(m.get)}</span>${!m.unknown && m.verdict === "down" ? `<span>Ask for ${money2(-m.diff)} more to make it even.</span>` : ""}</div>` : "";
      if (begun()) { $$("input", r).forEach((e) => (e.disabled = true)); $$("[data-d], [data-k], #tdA button", r).forEach((e) => (e.disabled = true)); $("#tdGo", r).textContent = "Finish recording this trade"; }
      $("#tdGo", r).disabled = !T.give.length || !(T.get.length || cash().cashIn) || !!m.unknown; };
    const rows = (box, list) => { box.innerHTML = list.map((x, k) => `<div class="tdrow"><span>${esc(x.name)}</span><input class="in num" data-v="${k}" inputmode="decimal" placeholder="$" aria-label="Worth" value="${esc(x.value)}"><button class="chip" data-d="${k}" aria-label="Remove">✕</button></div>`).join("");
      $$("[data-v]", box).forEach((e) => (e.oninput = () => { list[+e.dataset.v].value = num(e.value) || ""; calc(); })); $$("[data-d]", box).forEach((b) => (b.onclick = () => { list.splice(+b.dataset.d, 1); paint(); })); };
    const paint = () => { rows($("#tdG", r), T.give); rows($("#tdT", r), T.get);
      $("#tdS", r).innerHTML = seen.filter((x) => !T.get.some((y) => y.key === x.key)).map((x) => `<button type="button" class="chip" data-k="${esc(x.key)}">+ ${esc(x.name)}${x.value ? " " + money(x.value) : ""}</button>`).join(""); $$("[data-k]", r).forEach((b) => (b.onclick = () => { T.get.push({ ...seen.find((x) => x.key === b.dataset.k) }); paint(); })); calc(); };
    $("#tdQ", r).oninput = (e) => { const q = e.target.value.trim(), box = $("#tdF", r), have = items.filter((i) => !i.owner && ["in_hand", "listed"].includes(i.status) && !T.give.some((x) => x.id === i.id)); if (q.length < 2) return void (box.innerHTML = "");
      const hits = have.filter(invSearch(have, q)).slice(0, 6); box.innerHTML = hits.map((i) => `<button class="lprow" data-i="${esc(i.id)}"><span>${esc(englishTitle(i))}${i.qty > 1 ? ` ×${i.qty}` : ""}</span><small>${i.market > 0 ? money(worth(i)) : "no value"}</small></button>`).join("") || `<div class="cpnote">Nothing in your inventory matches.</div>`;
      $$("[data-i]", box).forEach((b) => (b.onclick = () => { const i = items.find((x) => x.id === b.dataset.i); T.give.push({ id: i.id, name: englishTitle(i) + ([i.grader, i.grade].filter(Boolean).length ? ` ${i.grader || ""} ${i.grade || ""}` : "") + (i.qty > 1 ? ` ×${i.qty}` : ""), value: worth(i) }); $("#tdQ", r).value = ""; box.innerHTML = ""; paint(); })); };
    $("#tdA", r).onsubmit = (e) => { e.preventDefault(); const n = $("#tdN", r).value.trim(); if (!n) return toast("Type the card's name"); T.get.push({ name: n, value: num($("#tdV", r).value) || "" }); $("#tdN", r).value = $("#tdV", r).value = ""; paint(); $("#tdN", r).focus(); };
    for (const [id, k] of [["#tdO", "cashOut"], ["#tdI", "cashIn"]]) $(id, r).oninput = (e) => { T[k] = e.target.value; calc(); };
    $("#tdX", r).onclick = () => { if (begun() && !confirm("This trade is part way recorded. Start over anyway? Check your list for what already saved.")) return; trade = null; keepTrade(); tradeSheet(); };
    $("#tdGo", r).onclick = async (e) => {
      const go = e.target; if ($("#tdN", r).value.trim()) return toast("Tap Add first, or clear the name you typed"); if (!confirm(`Record this trade? ${T.give.length} item${T.give.length > 1 ? "s" : ""} leave${T.give.length > 1 ? "" : "s"} your inventory${T.get.length ? ` and ${T.get.length} come${T.get.length > 1 ? "" : "s"} in` : ""}.`)) return;
      const { sold, cost } = (T.plan ||= settleTrade({ give: T.give, get: T.get, ...cash() })), today = new Date().toISOString().slice(0, 10); go.disabled = true; keepTrade();
      try {
        // Theirs first: if the signal drops half way, trying again picks up where it stopped instead of doubling anything.
        for (const [k, x] of T.get.entries()) if (!x.done) { const R = x.read, base = IL.toItems({ rows: [[x.name, String(x.value)]] }, { title: 0, market: 1 }).items[0];
          if (!x.nid) { x.nid = crypto.randomUUID(); keepTrade(); } try { await be.addItems(storeId, [{ id: x.nid, ...base, ...(R ? { title: R.title, type: R.kind || base.type, category: R.category || base.category, set_name: R.set_name || null, card_number: R.number || null, variant: R.variant || null, year: R.year || null, grader: R.grader || null, grade: R.grade || null, cert: R.cert || null, condition: R.condition || null } : {}), cost: cost[k], market_src: R?.comps?.source || "Your trade", source: "trade", received_at: today, attributes: {} }]); } catch (q) { if (!/duplicate key/i.test(q.message || "")) throw q; }   // it did save, the answer just got lost
          x.done = true; keepTrade(); }
        for (const [k, x] of T.give.entries()) if (!x.done) { await be.sellItem(x.id, { price: sold[k], on: "trade", fees: 0 }); sales().drop(x.id); x.done = true; keepTrade(); }
        closeListings(T.give.map((x) => x.id)); trade = null; keepTrade(); closeSheet(); toast("Trade recorded ✓"); refresh();
      } catch (x) { calc(); go.disabled = false; toast("Not finished: " + plainErr(x.message) + " Tap Record again.", 6000); }
    };
    paint();
  });
}
// Fix anything about an item after it's saved. Only what changed is sent.
function editSheet(i, at = "") {
  const T = [["title", "Name"], ["set_name", "Set / series"], ["card_number", "Number"], ["variant", "Variant"], ["year", "Year"], ["grader", "Grading company"], ["grade", "Grade"], ["cert", "Cert number"], ["condition", "Condition"], ["location", "Where it is"]];
  const N = [["qty", "How many"], ["cost", "Paid each $"], ...(i.status === "sold" ? [] : [["market", "Worth each $"]]), ...(i.status === "sold" ? [["sold_price", "Sold for $"], ["fees", "Fees $"], ["ship_cost", "Shipping $"]] : [])];
  const field = ([k, l], n) => `<div class="field"${k === "title" ? ` style="grid-column:1/-1"` : ""}><label for="ed_${k}">${l}</label><input class="in${n ? " num" : ""}" id="ed_${k}" ${n ? `inputmode="decimal"` : `maxlength="200"`} value="${esc(i[k] ?? "")}"></div>`;
  openSheet(`<h3>Edit</h3><div class="grid2">${T.slice(0, 1).map((f) => field(f)).join("")}${N.map((f) => field(f, 1)).join("")}${T.slice(1).map((f) => field(f)).join("")}</div>
    <div class="field"><label for="ed_category">Kind of collectible</label><select class="in" id="ed_category">${CATS.filter(([k]) => k).map(([k, l]) => `<option value="${k}" ${k === i.category ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>
    <div class="field"><label for="ed_notes">Notes</label><textarea class="in" id="ed_notes" rows="2">${esc(i.notes || "")}</textarea></div>
    <button class="btn" id="edGo">Save</button>${["in_hand", "in_transit", "listed"].includes(i.status) ? `<button class="btn ghost" id="edOut">Take it off my list</button>` : ""}<div class="cpnote" role="status">Changing the card or grade doesn't change the price by itself. Tap Refresh price after.</div>`, (r) => {
    // market = their own number: it's saved locked, so automatic prices leave it alone.
    const save = async ({ market, ...patch }, b) => { b.disabled = true; try { if (Object.keys(patch).length) await be.updateItem(i.id, patch);
      if (market != null) { if (be.fixPrice) await be.fixPrice(i.id, market); else await be.updateItem(i.id, { market, market_src: "Set by you" }); } if (patch.sold_price != null) for (const sh of shows) if ((sh.show_items || []).some((x) => x.item_id === i.id && sameSale(x, i))) await be.updateShowItem(sh.id, i.id, { sold_price: patch.sold_price }); if (patch.status === "cancelled") closeListings([i.id], "removed"); if (wheel) wheel.picks = null; await refresh(); if (patch.status) { closeSheet(); toast("Taken off. It's under All if you need it back."); } else { itemSheet(i.id); toast("Saved ✓"); } } catch (e) { b.disabled = false; toast(plainErr(e.message)); } };
    $("#edGo", r).onclick = (e) => {
      const p = {}; for (const [k] of [...T, ["notes"]]) { const v = $("#ed_" + k, r).value.trim(); if (v !== String(i[k] ?? "").trim()) p[k] = v || null; }
      for (const [k, l] of N) { const raw = $("#ed_" + k, r).value.trim(); if (raw === String(i[k] ?? "")) continue; const v = raw === "" ? null : num(raw); if (raw !== "" && !(v >= 0)) return toast(`${l}: type a number`); if (k === "qty" && !(Number.isInteger(v) && v > 0)) return toast("How many: 1 or more"); if (k === "sold_price" && v == null) return toast("Use Undo sale to take the sale off"); if (k === "market" && !(v > 0)) return toast("Worth: type a number above 0"); p[k] = v; }
      const kind = $("#ed_category", r).value; if (kind && kind !== i.category) p.category = kind;
      if ("title" in p && !p.title) return toast("It needs a name");
      if (!Object.keys(p).length) return itemSheet(i.id);
      // A card that got its grade is a slab; one that lost its company isn't.
      const co = "grader" in p ? p.grader : i.grader, gr = "grade" in p ? p.grade : i.grade; if (("grader" in p || "grade" in p) && i.type === "raw" && co && gr) p.type = "slab"; else if ("grader" in p && !co && i.type === "slab") p.type = "raw";
      save(p, e.target);
    };
    if (at) { const f = $("#ed_" + at, r); f?.focus(); f?.select(); }
    $("#edOut", r)?.addEventListener("click", (e) => { if (confirm("Take this off your list? It stays under All, so you can put it back.")) save({ status: "cancelled" }, e.target); });
  });
}
// Gone from the vault: take your own Market listing for it down too, so nobody makes an offer on it.
async function closeListings(ids, as = "sold") {
  if (!be.market || be.market.pc) return;
  try { for (const l of (await be.market.mine()).filter((l) => l.status === "active" && ids.includes(l.item_id))) await be.market.setStatus(l.id, as); }
  catch (e) { console.error(e); toast("Your Market listing for this may still be up. Check Market > For sale > Mine.", 6000); }
}
function listingTitle(i) {
  return [i.year, i.brand, i.title, i.set_name, i.card_number && "#" + i.card_number, i.variant, i.grader && i.grade ? `${i.grader} ${i.grade}` : i.condition, i.size && "Size " + i.size]
    .filter(Boolean).join(" ").replace(/\s+/g, " ").slice(0, 80);
}
// Bring in a spreadsheet: pick the file or paste the cells, check what it found, then add. Nothing is saved until the last tap.
function bringList() {
  let T = null, map = {};
  openSheet("", (r) => {
    const start = (why = "") => {
      r.innerHTML = `<h3>Bring in a list</h3><p class="lead">From another app or your own spreadsheet. In Excel or Google Sheets, save it as CSV first, or copy the cells and paste them here.</p>
        <label class="btn" style="display:flex;justify-content:center">${ic("doc")}Choose a file<input type="file" id="ilF" accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values" class="sr" style="position:absolute;opacity:0;width:1px;height:1px"></label>
        <div class="field"><label for="ilT">Or paste it</label><textarea class="in" id="ilT" rows="5" placeholder="Name, Set, Number, Grade, Cost…"></textarea></div><button class="btn sec" id="ilP">Read what I pasted</button><div class="cpnote bad" role="status">${esc(why)}</div>`;
      const read = (text) => { if (/^PK|\u0000/.test(text.slice(0, 200))) return start("That's an Excel file. In Excel use File, Save As, CSV, then pick that one."); T = IL.readTable(text); if (!T.rows.length) return start("No lines found in that. The first line should name the columns."); if (T.rows.length > 5000) return start("That's more than 5,000 lines. Split it into smaller files."); map = IL.guess(T.head); check(); };
      $("#ilF", r).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 8e6) return start("That file is too big."); read(await f.text()); };
      $("#ilP", r).onclick = () => read($("#ilT", r).value);
    };
    const check = () => {
      const x = IL.toItems(T, map, items), n = x.items.reduce((a, i) => a + i.qty, 0), cost = x.items.reduce((a, i) => a + (i.cost || 0) * i.qty, 0), left = [x.here && `${fmtN(x.here)} already in your vault`, x.noName && `${fmtN(x.noName)} with no name`, x.zero && `${fmtN(x.zero)} sold or with none left`].filter(Boolean);
      const used = new Set(Object.values(map)), extra = T.head.filter((h, k) => h && !used.has(k));
      r.innerHTML = `<h3>${x.items.length ? `${fmtN(x.items.length)} line${x.items.length > 1 ? "s" : ""} ready` : "Nothing to add"}</h3>
        <p class="lead">${x.items.length ? `${fmtN(n)} item${n > 1 ? "s" : ""}${cost ? `, ${money(cost)} paid` : ", no cost found"}.` : map.title == null ? "Pick which column has the name." : ""}${left.length ? ` Left out: ${left.join(", ")}.` : ""}</p>
        ${x.items.slice(0, 4).map((i) => `<div class="spwho"><b>${esc(i.title)}${i.qty > 1 ? ` ×${i.qty}` : ""}</b><span>${esc([i.set_name, i.card_number && "#" + i.card_number, i.grader && `${i.grader} ${i.grade}`, i.cost != null && `paid ${money2(i.cost)}`, i.market != null && `worth ${money2(i.market)}`].filter(Boolean).join(" · "))}</span></div>`).join("")}
        <details class="edit" id="ilD" ${map.title == null || r.dataset.open ? "open" : ""}><summary>Wrong column? Fix it here ›</summary>${IL.FIELDS.map(([f, l]) => `<div class="wline" style="justify-content:space-between;margin-top:6px"><label for="il_${f}">${l}</label><select class="in" id="il_${f}" data-f="${f}" style="width:55%"><option value="-1">None</option>${T.head.map((h, k) => `<option value="${k}" ${map[f] === k ? "selected" : ""}>${esc(h || `Column ${k + 1}`)}</option>`).join("")}</select></div>`).join("")}${extra.length ? `<div class="cpnote">Not used: ${esc(extra.slice(0, 12).join(", "))}</div>` : ""}</details>
        ${x.items.length ? `<button class="btn" id="ilGo">Add them to my vault</button>` : ""}<button class="btn ghost" id="ilB">Pick a different file</button><div class="cpnote" id="ilM" role="status">Prices come from your list. Always double-check them.</div>`;
      $("#ilD", r).ontoggle = (e) => { if (e.target.open) r.dataset.open = 1; else delete r.dataset.open; };
      $$("[data-f]", r).forEach((s) => (s.onchange = () => { const v = +s.value; if (v < 0) delete map[s.dataset.f]; else { for (const k in map) if (map[k] === v) delete map[k]; map[s.dataset.f] = v; } check(); }));
      $("#ilB", r).onclick = () => start();
      if ($("#ilGo", r)) $("#ilGo", r).onclick = async (e) => {
        e.target.disabled = true; let done = 0;
        try { await be.addItems(storeId, x.items, (k) => { done = k; if ($("#ilM", r)) $("#ilM", r).textContent = `Added ${fmtN(k)} of ${fmtN(x.items.length)}…`; }); closeSheet(); await refresh(); $('#tabs button[data-t="inv"]').click(); toast(`${fmtN(x.items.length)} added ✓`); }
        catch (err) { await refresh().catch(() => {}); if (!r.isConnected) return; check(); const m = $("#ilM", r); m.textContent = `${done ? `${fmtN(done)} were added, then it stopped. ` : ""}${plainErr(err.message)} Tap Add again: nothing goes in twice.`; m.classList.add("bad"); }
      };
    };
    start();
  });
}
// Your whole list as a spreadsheet, yours to keep. Phones get the share menu, computers get a download.
async function saveList() {
  const mine = items.filter((i) => !i.owner && i.status !== "merged"); if (!mine.length) return toast("Nothing to save yet");
  const name = `vault-decks-${new Date().toISOString().slice(0, 10)}.csv`, file = new File([IL.toSheet(mine)], name, { type: "text/csv" });
  if (matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const a = document.createElement("a"), u = URL.createObjectURL(file); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 30000); toast(`${fmtN(mine.length)} items saved to ${name}`);
}
const FEE_PCT = { whatnot: 0.08 + 0.029, ebay: 0.1325, tiktok: 0.08, mercari: 0.10, facebook: 0.05, market: 0 };   // rough defaults; editable
function sellSheet(i, showId = null, after = null, opts = {}) {
  openSheet(`<h3>Sold: ${esc(i.title || "")}</h3>
    <div class="chips" style="margin:10px -18px 0;padding:0 18px" id="soOn">${SELL_ON.map(([k, l]) => `<button class="chip ${k === (opts.on || "whatnot") ? "on" : ""}" data-k="${k}">${l}</button>`).join("")}</div>
    <div class="grid3"><div class="field"><label>Sold for $</label><input class="in num" id="soP" inputmode="decimal" value="${opts.price ?? i.list_price ?? ""}"></div>
      <div class="field"><label>Fees $</label><input class="in num" id="soF" inputmode="decimal" placeholder="auto"></div>
      <div class="field"><label>Ship $</label><input class="in num" id="soS" inputmode="decimal"></div></div>
    ${showId ? `<div class="field"><label>Buyer</label><input class="in" id="soB" placeholder="username"></div>` : ""}
    ${(i.qty || 1) > 1 ? `<div class="note">This marks all ${i.qty} as sold. Enter the total for all of them.</div>` : ""}<div class="note" id="soCalc"></div>
    <button class="btn" id="soGo">Save sale</button>`, (r) => {
    let on = opts.on || "whatnot"; if (opts.on) setTimeout(() => r.querySelector("#soOn .chip.on")?.scrollIntoView({ inline: "center", block: "nearest" }), 50);
    const calc = () => {
      const p = num($("#soP").value) || 0, f = $("#soF").value === "" ? +(p * (FEE_PCT[on] || 0)).toFixed(2) : num($("#soF").value), s = num($("#soS").value) || 0;
      const pr = p - f - s - (i.cost || 0) * (i.qty || 1);
      $("#soCalc").innerHTML = p ? `Fees ~${money2(f)} · profit <b class="${pr >= 0 ? "up" : "down"}">${money2(pr)}</b>` : "";
      return { p, f, s };
    };
    $$("#soOn .chip", r).forEach((c) => (c.onclick = () => { on = c.dataset.k; $$("#soOn .chip", r).forEach((x) => x.classList.toggle("on", x === c)); calc(); }));
    ["#soP", "#soF", "#soS"].forEach((s) => ($(s, r).oninput = calc));
    $("#soGo", r).onclick = async () => {
      const { p, f, s } = calc(); if (!p) return toast("Enter the sale price");
      const go = $("#soGo", r); go.disabled = true;
      const sale = { price: p, on, fees: f, ship: s, show: showId, buyer: $("#soB")?.value.trim() || null }; let kept = false;
      try { const x = await sellOne(i, sale); kept = x.kept; Object.assign(items.find((y) => y.id === i.id) || {}, x.row); }
      catch (e) { go.disabled = false; return toast("Not saved: " + plainErr(e.message), 6000); }
      if (!kept) closeListings([i.id]); closeSheet(); toast(kept ? "Not sent yet. Sale saved on this phone, it goes in by itself." : "Sale saved ✓", kept ? 5000 : undefined); await refresh(); if (kept) drawTab(true); after?.();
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
    $("#liGo", r).onclick = async () => { try { await be.updateItem(i.id, { status: "listed", list_price: num($("#liP").value), listed_on: on }); } catch (e) { return toast("Not saved: " + plainErr(e.message), 6000); } navigator.clipboard?.writeText($("#liT").value); closeSheet(); toast("Listed ✓ title copied"); refresh(); };
  });
}

// ====================================================================== SHOWS
function showTotals(sh) {
  const its = (sh.show_items || []).map((si) => ({ si, it: items.find((i) => i.id === si.item_id) })).filter((x) => x.it);
  const cost = its.reduce((a, x) => a + siUnits(x.si, x.it).cost, 0);
  const market = its.reduce((a, x) => a + siUnits(x.si, x.it).market, 0);
  const sold = its.filter((x) => x.si.sold_price != null);
  const soldSum = sold.reduce((a, x) => a + Number(x.si.sold_price), 0);
  const profit = sold.reduce((a, x) => a + ((x.it.status === "sold" ? x.it.profit : null) ?? (Number(x.si.sold_price) - siUnits(x.si, x.it).cost - (sh.wheel?.done?.fees?.[x.it.id] || 0))), 0);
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
      <button class="btn sec sttool" id="stVoice">${ic("mic")}Voice control</button>
      <button class="btn sec sttool" id="stPull" style="grid-column:1/-1;flex-direction:row">Log a pull</button>
    </div><div class="cpnote" id="stMsg"></div>` : be.stageLink ? `<div class="sec-t">Stream tools</div>
    <div class="sttools two">
      <button class="btn sttool" id="stPad" style="grid-column:1/-1;flex-direction:row;padding:14px;font-size:15px">${ic("live")}Live controls</button>
      <button class="btn sec sttool" id="stLink">${ic("live")}Stream overlay</button>
      <button class="btn sec sttool" id="stChase">${ic("cards")}Chase board</button>
      <button class="btn sec sttool" id="stPull">${ic("doc")}Log a pull</button>
      <button class="btn sec sttool" id="stSlab">${ic("scan")}Slab check</button>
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
  if ($("#stPad")) $("#stPad").onclick = () => livePad();
  if ($("#stSlab")) {
    $("#stSlab").onclick = async () => { if (!be.certLookup) return toast("Slab check needs the online app"); try { await openSlabCheck(slabTools()); } catch (e) { toast(e.message); } };
  }
  $("#newShow").onclick = () => newShowSheet();
  $$("#showsBox .showcard").forEach((b) => (b.onclick = () => { openShowId = b.dataset.id; drawShows(); window.scrollTo({ top: 0 }); }));
}
// What goes on stream for something you own: your sales price only (never the "worth" floor), your photo when there's no card picture.
const streamItem = async (i) => ({ item_id: i.id, title: englishTitle(i), set: i.set_name, number: i.card_number, variant: i.variant, grader: i.grader, grade: i.grade, cert: i.cert, price: i.comp_market ?? null, pop: i.pop, verified: !!i.attributes?.cert_check?.ok,
  ladder: ladderOf(i), img: i.comps?.image || (/^https:/.test(picOf(i) || "") && !/\/storage\/v1\//.test(picOf(i)) ? picOf(i) : await boardPic(picOf(i), 300, 0.7)) });
// The page to keep open during a show: log a spot, take it back, put a card up, hide everything. Also fits an OBS dock (the app address with ?live).
// The full-size photo for the big hit moment: the board itself only carries small ones. Never holds the hit up for more than a second or so.
const hitPic = async (x) => { const i = x?.item_id && items.find((y) => y.id === x.item_id), u = i && (i.attributes?.img_official?.url || picOf(i)); return u ? Promise.race([boardPic(u, 420, 0.75), new Promise((ok) => setTimeout(() => ok(""), 1500))]).catch(() => "") : ""; };
async function livePad() {
  let s = await be.overlayGet(storeId), list = await be.pullsGet(storeId), bd = await be.chaseGet(storeId);
  const chaseUp = () => (bd?.items || []).filter((x) => !x.hit), chaseBy = (n, card) => { const c = card.toLowerCase(); return (c && chaseUp().find((x) => x.title.trim().toLowerCase() === c)) || chaseUp().find((x) => String(x.spots || "").split(",").some((p) => { const [a, b] = p.split("-").map((v) => Number(v.trim())); return b ? n >= a && n <= b : n === a; })); };
  openSheet("", (r) => { stayAwake();
    const say = (t, bad) => { const m = $("#lpM", r); if (m) { m.textContent = t; m.classList.toggle("bad", !!bad); } };
    const recent = () => { try { return JSON.parse(localStorage.getItem("vd_recent_" + storeId)) || []; } catch { return []; } };
    const mark = () => $$("[data-w]", r).forEach((x) => x.classList.toggle("on", x.dataset.w === $("#lpC", r).value));
    const paint = () => {
      const last = list.at(-1);
      $("#lpS", r).innerHTML = s.spots ? `<b class="num">${s.spots.left}</b> of ${s.spots.total} spots left` : `<button class="btn sec sm" id="lpT">Set spots</button>`;
      if ($("#lpT", r)) $("#lpT", r).onclick = async () => { const n = parseInt(prompt("How many spots on the wheel?", "") || "", 10); if (!(n > 0)) return; s = await be.overlaySave({ spots: { total: Math.min(n, 5000), left: Math.max(0, Math.min(n, 5000) - new Set(list.filter((p) => p.spot > 0).map((p) => p.spot)).size - list.filter((p) => p.pick).length) } }, storeId); paint(); };
      // Buyers you already typed, and the prizes that come up most: one tap instead of typing.
      const tally = (f) => { const m = new Map(); list.forEach((p, k) => { const v = String(f(p) || "").trim(); if (!v) return; const x = m.get(v.toLowerCase()) || { v, n: 0, k: 0 }; x.v = v; x.n++; x.k = k; m.set(v.toLowerCase(), x); }); return [...m.values()]; };
      $("#lpBL", r).innerHTML = tally((p) => p.by).sort((a, b) => b.k - a.k).slice(0, 200).map((x) => `<option value="${esc(x.v)}">`).join("");
      $("#lpP", r).innerHTML = chaseUp().slice(0, 12).map((x) => `<button type="button" class="chip chs" data-w="${esc(x.title)}">★ ${esc(x.title)}</button>`).join("") + tally((p) => !p.hit && p.card).filter((x) => x.n > 1).sort((a, b) => b.n - a.n).slice(0, 5).map((x) => `<button type="button" class="chip" data-w="${esc(x.v)}">${esc(x.v)}</button>`).join("");
      $$("[data-w]", r).forEach((x) => (x.onclick = () => { const c = $("#lpC", r); c.value = c.value === x.dataset.w ? "" : x.dataset.w; mark(); ($("#lpN", r).value ? $("#lpB", r) : $("#lpN", r)).focus(); })); mark();
      $("#lpL", r).innerHTML = last ? `<span>Last: ${last.spot != null ? "<b>#" + last.spot + "</b> " : ""}${esc(last.card || "Base pull")}${last.by ? " · " + esc(last.by) : ""}${last.hit ? " · HIT" : ""}</span><button class="btn sec sm" id="lpE">Fix</button><button class="btn sec sm" id="lpU">Undo</button>` : `<span>No spots logged yet</span>`;
      if ($("#lpE", r)) $("#lpE", r).onclick = async () => { const by = prompt("Buyer", last.by || ""); if (by === null) return; const card = last.hit ? last.card : prompt("What they got", last.card || ""); if (card === null) return; list = await be.pullFix({ by: by.trim(), card: card.trim() }, storeId); paint(); say("Fixed."); };
      if ($("#lpU", r)) $("#lpU", r).onclick = async (e) => { e.target.disabled = true; list = await be.pullUndo(storeId); s = await be.overlayGet(storeId); bd = await be.chaseGet(storeId); paint(); say("Taken back."); };
      const h = $("#lpH", r); h.textContent = s.pause ? "Show the overlay again" : "Hide everything"; h.classList.toggle("on", s.pause);
      const R = recent(); $("#lpR", r).innerHTML = R.length ? `<div class="sec-t">On stream lately</div>${R.map((c, k) => `<button class="lprow" data-r="${k}"><span>${esc(c.title)}</span><small>${esc([c.grader, c.grade].filter(Boolean).join(" ") || c.set || "")}</small></button>`).join("")}` : "";
      $$("[data-r]", r).forEach((x) => (x.onclick = () => put(R[+x.dataset.r])));
    };
    const put = async (c) => { say("Sending…"); try { const x = await goLive(c, true); say(s.pause ? "Sent, but the overlay is hidden." : x.shown ? `${c.title} is on stream${inWheel(c) ? ", price hidden (it's in a wheel)" : ""}.` : "Sent, but no overlay is open.", s.pause || !x.shown); paint(); } catch (e) { say(plainErr(e.message), true); } };
    r.innerHTML = `<div class="lphead"><h3>Live controls</h3><span id="lpS"></span></div>
      ${isStaff() ? `<div class="cpnote">You're signed in as staff: spots you log show on the stream but stay on this device. Log the whole show here, or ask the owner to make you an admin.</div>` : ""}<form id="lpF" class="lpform"><input class="in num" id="lpN" inputmode="numeric" placeholder="Spot" aria-label="Spot number" autocomplete="off"><input class="in" id="lpB" placeholder="Buyer" aria-label="Buyer" list="lpBL" autocomplete="off" autocapitalize="none"><button class="btn">Log it</button></form><datalist id="lpBL"></datalist>
      <input class="in" id="lpC" placeholder="What they got (optional)" aria-label="What they got" autocomplete="off" style="margin-top:8px"><div class="chips lpp" id="lpP"></div>
      <div class="lplast" id="lpL"></div><div class="cpnote" id="lpM" role="status"></div>
      ${be.picksGet ? `<button class="btn sec" id="lpK" style="margin-top:10px">Winner picks a number</button>` : ""}
      <div class="ovbtn"><button class="btn ghost" id="lpX">Clear the card</button><button class="btn ghost" id="lpH"></button><button class="btn ghost" id="lpG" style="grid-column:1/-1">Spot board and who got what</button></div>
      <div class="sec-t">Put something on stream</div><input class="in" id="lpQ" type="search" placeholder="Search your inventory" aria-label="Search your inventory" autocomplete="off"><div id="lpF2"></div><div id="lpR"></div>`;
    paint();
    $("#lpF", r).onsubmit = async (e) => { e.preventDefault(); const n = parseInt($("#lpN", r).value, 10), by = $("#lpB", r).value.trim(), card = $("#lpC", r).value.trim(); if (!(n > 0)) return say("Type the spot number.", true);
      if (list.some((p) => p.spot === n) && !confirm(`Spot ${n} was already logged. Log it again?`)) return;
      const b = $("#lpF button", r); b.disabled = true;
      try { const x = await be.chaseSpot(n, by, storeId, card, await hitPic(chaseBy(n, card))); say((x.hit ? `HIT! ${x.card}${by ? " for " + by : ""}` : `Spot ${n} logged.`) + (x.sent === false ? " No connection: the stream catches up when it's back." : ""), x.sent === false); for (const k of ["#lpN", "#lpB", "#lpC"]) $(k, r).value = ""; $("#lpN", r).focus(); navigator.vibrate?.(x.hit ? [40, 40, 120] : 20); }
      catch (err) { say(plainErr(err.message), true); } finally { b.disabled = false; }
      list = await be.pullsGet(storeId); s = await be.overlayGet(storeId); bd = await be.chaseGet(storeId); paint(); };
    $("#lpC", r).oninput = mark;
    $("#lpG", r).onclick = () => spotBoard(); if ($("#lpK", r)) $("#lpK", r).onclick = () => pickBoard();
    $("#lpX", r).onclick = async () => { const ok = await be.liveClear(); say(ok === false ? "That didn't reach the stream." : "Cleared.", ok === false); };
    $("#lpH", r).onclick = async () => { s = await be.overlaySave({ pause: !s.pause }, storeId); paint(); say(!s.sent ? "That didn't reach the stream." : s.pause ? "Overlay hidden." : "Overlay is back.", !s.sent); };
    $("#lpQ", r).oninput = (e) => { const q = e.target.value.trim(), box = $("#lpF2", r), have = items.filter((i) => !["sold", "cancelled", "in_transit"].includes(i.status)); if (q.length < 2) { box.innerHTML = ""; return; }
      const hits = have.filter(invSearch(have, q)).slice(0, 8); box.innerHTML = hits.map((i) => `<button class="lprow" data-i="${esc(i.id)}"><span>${esc(englishTitle(i))}</span><small>${esc([i.grader, i.grade].filter(Boolean).join(" ") || i.set_name || "")}</small></button>`).join("") || `<div class="cpnote">Nothing in your inventory matches.</div>`;
      $$("[data-i]", box).forEach((x) => (x.onclick = async () => { x.disabled = true; await put(await streamItem(items.find((i) => i.id === x.dataset.i))); x.disabled = false; })); };
  });
}
// One tap from a committed wheel to live: spots counter, the top prizes up as chase cards, a clean list of pulls. No prices leave this screen.
async function wheelLive(sh) {
  const old = (await be.pullsGet(storeId)).length, had = ((await be.chaseGet(storeId))?.items || []).length;
  if ((old || had) && !confirm(`Start this wheel fresh?\n\nThis clears ${[old && `${old} logged spot${old > 1 ? "s" : ""}`, had && `${had} chase card${had > 1 ? "s" : ""}`].filter(Boolean).join(" and ")} from last time.${old ? " If you still need that packing list, press Cancel and copy it from Live controls > Spot board first." : ""}`)) return false;
  const seen = new Set(), top = [];
  for (const { si, it } of showTotals(sh).its.filter((x) => ["high", "mid"].includes(x.si.tier) && (x.si.units ?? 1) === 1).sort((a, b) => (a.si.tier === "high" ? 0 : 1) - (b.si.tier === "high" ? 0 : 1) || (Number(b.it.market) || 0) - (Number(a.it.market) || 0))) {
    if (top.length >= 12) break; if (seen.has(it.id)) continue; const st = setIn(sh, it); (st ? st.xs.map((x) => x.it.id) : [it.id]).forEach((x) => seen.add(x));
    top.push({ item_id: it.id, title: st ? W.slotTitle(st.xs.map((x) => ({ it: x.it, n: x.n }))) : englishTitle(it), sub: [it.grader, it.grade].filter(Boolean).join(" "), img: await boardPic(it.attributes?.img_official?.url || picOf(it)), value: it.market ?? null });
  }
  for (let k = 0; k < Math.min(3, sh.wheel.cfg.binders | 0); k++) top.push({ title: "Binder", sub: "" });
  await be.updateShow(sh.id, { status: "live" }); sh.status = "live"; drawShow(sh);
  await be.liveClear?.();   // a card left up from before could still have its price on it
  await be.pullsClear(storeId); await be.picksSet?.(wheelStacks(sh), storeId, true, sh.id); await be.chaseSave({ title: "Chase cards", note: "", items: top }, storeId);
  const n = sh.wheel.cfg.spots | 0, s = await be.overlaySave({ wheel: true, pause: false, board: top.length > 0, spots: n > 0 ? { total: n, left: n } : null }, storeId);
  toast(s.sent ? `Live. ${n} spots, ${top.length} chase card${top.length === 1 ? "" : "s"}` : "Ready, but it didn't reach the stream. Check your internet.", 4500); return true;
}
// Run a show one item at a time: it's on the stream, type what it went for, next one comes up by itself.
function runShow(sh) {
  const rows = () => showTotals(sh).its.filter((x) => !["cancelled", "returned", "merged"].includes(x.it.status)), asRow = ({ si, it }) => ({ id: it.id, pos: si.position ?? 0, sold: it.status === "sold" }), passed = new Set(), K = "vd_run_stream"; let cur = nextUp(rows().map(asRow)), last = null, busy = false, open = true, wait, clashed;
  openSheet(`<div id="rnB"></div>`, (r) => { stayAwake(); running = true;
    const say = (t, bad) => { const m = $("#rnM", r); if (m) { m.textContent = t; m.classList.toggle("bad", !!bad); } };
    const streaming = () => !!be.livePush && localStorage.getItem(K) !== "0";
    const send = async () => { const id = cur?.id, it = items.find((x) => x.id === id); if (!open || !it || !streaming()) return; try { const card = await streamItem(it); if (!open || cur?.id !== id) return; const then = nextUp(rows().map(asRow).filter((y) => y.id !== id), cur.pos, passed), up = then && items.find((y) => y.id === then.id); const x = await goLive({ ...card, hold: true, next: up ? englishTitle(up) : undefined }, true); if (!open) return void be.liveClear?.(); if (cur?.id === id) say(x?.shown ? "On stream ✓" : "No overlay is open right now.", !x?.shown); } catch (e) { say(plainErr(e.message), true); } };
    const go = (to, after = 0) => { cur = to; paint(); clearTimeout(wait); if (after) wait = setTimeout(() => $("#rnB")?.isConnected && send(), after); else if (cur) send(); };
    const stamp = async (i, who) => { if (streaming()) try { const c = await streamItem(i); if (open) await be.livePush({ ...noWheelPrice(c, inWheel(c)), sold: who || true }, storeId); } catch { /* the sale is saved either way */ } };
    const paint = () => {
      const t = showTotals(sh), all = rows().sort((a, b) => a.si.position - b.si.position), x = cur && all.find((y) => y.it.id === cur.id), left = all.filter((y) => y.it.status !== "sold").length;
      const rate = pace(all.filter((y) => y.si.sold_price != null).map((y) => ({ at: y.it.sold_at, price: y.si.sold_price }))), then = x && nextUp(all.map(asRow).filter((y) => y.id !== cur.id), cur.pos, passed), up = then && items.find((i) => i.id === then.id);
      const head = `<div class="lphead"><h3>${esc(sh.name)}</h3><span><b class="num">${left}</b> to go</span></div><div class="rnst"><span>Sold <b class="num">${money(t.soldSum)}</b></span><span>Profit <b class="num ${t.profit >= 0 ? "up" : "down"}">${money(t.profit)}</b></span>${rate ? `<span><b class="num">${money(rate)}</b> an hour</span>` : ""}</div>`;
      const undo = last ? `<div class="lplast"><span>Last: ${esc(englishTitle(last))} · ${money2(last.sold_price)}</span><button class="btn sec sm" id="rnU">Undo</button></div>` : "";
      if (!x) { $("#rnB", r).innerHTML = `${head}<div class="empty">${ic("check")}<b>That's everything</b>${t.soldN} sold for ${money(t.soldSum)}.</div>${undo}${t.soldN ? `<button class="btn" id="rnPk">Pack orders</button>` : ""}<button class="btn ${t.soldN ? "ghost" : ""}" id="rnX">Done</button>`; paintIcons(r); }
      else {
        const i = x.it, u = siUnits(x.si, i), many = (i.qty || 1) > 1;
        const line = all.filter((y) => y.it.status !== "sold" && y.it.id !== i.id);
        $("#rnB", r).innerHTML = `${head}<div class="${line.length ? "rntwo" : ""}"><div><div class="rncard">${picOf(i) ? `<img src="${esc(picOf(i))}" alt="">` : `<div class="ph">${CAT[i.category]?.e || ""}</div>`}<div><b>${esc(englishTitle(i))}</b><div>${esc([[i.grader, i.grade].filter(Boolean).join(" "), i.set_name, i.condition].filter(Boolean).join(" · "))}</div>
            <div class="rnnum"><span>Start <b class="num">${x.si.start_bid != null ? money2(x.si.start_bid) : "—"}</b></span><span>Cost <b class="num">${u.cost > 0 ? money2(+u.cost.toFixed(2)) : "—"}</b></span><span>Worth <b class="num">${u.market > 0 ? money(u.market) : "—"}</b></span></div></div></div>
          ${many ? `<div class="cpnote">All ${i.qty} go together. Type the total.</div>` : ""}
          <form id="rnF" class="lpform rnform"><input class="in num" id="rnP" inputmode="decimal" placeholder="Sold for $" aria-label="Sold for" autocomplete="off"><input class="in" id="rnW" placeholder="Buyer" aria-label="Buyer" list="rnL" autocomplete="off" autocapitalize="none"><datalist id="rnL">${[...new Set(all.map((y) => y.si.buyer).filter(Boolean))].map((n) => `<option value="${esc(n)}">`).join("")}</datalist><button class="btn">Sold</button></form>
          <div class="cpnote" id="rnC"></div><div class="cpnote" id="rnM" role="status"></div>${undo}
          <div class="ovbtn"><button class="btn ghost" id="rnK">Pass for now</button><button class="btn ghost ${streaming() ? "on" : ""}" id="rnS" ${be.livePush ? "" : "hidden"} aria-pressed="${streaming()}">${streaming() ? "Stream: on" : "Stream: off"}</button></div>
          ${up ? `<div class="cpnote">Next: ${esc(englishTitle(up))}</div>` : ""}<button class="btn ghost" id="rnX">Stop here</button></div>
          ${line.length ? `<div class="rnline"><div class="sec-t">Jump to</div>${line.length > 8 ? `<input class="in" id="rnQ" placeholder="Find an item" aria-label="Find an item in this show" autocomplete="off">` : ""}<div class="rnlist">${line.map((y) => `<button data-go="${esc(y.it.id)}"><span>${esc(englishTitle(y.it))}</span><small>${esc([y.it.grader, y.it.grade].filter(Boolean).join(" "))}${passed.has(y.it.id) ? " passed" : ""}</small></button>`).join("")}</div></div>` : ""}</div>`;
        // A viewer asks for one: tap it and it's up now. The one you were on isn't marked passed, so it comes back around.
        $$("[data-go]", r).forEach((b) => (b.onclick = () => { if (busy) return; const y = rows().find((z) => z.it.id === b.dataset.go); if (!y || y.it.status === "sold") return paint(); passed.delete(y.it.id); go(asRow(y)); $("#sheet").scrollTop = 0; $("#rnP", r)?.focus({ preventScroll: true }); }));
        if ($("#rnQ", r)) $("#rnQ", r).oninput = (e) => { const w = e.target.value.toLowerCase().split(/\s+/).filter(Boolean); $$("[data-go]", r).forEach((b) => { const t = b.textContent.toLowerCase(); b.hidden = !w.every((x) => t.includes(x)); }); };
        const fees = (p) => +(p * (FEE_PCT[sh.platform || "whatnot"] || 0)).toFixed(2);
        $("#rnP", r).oninput = (e) => { const p = num(e.target.value), m = p > 0 ? p - fees(p) - (i.cost || 0) * (i.qty || 1) : null; $("#rnC", r).innerHTML = m == null ? "" : `Fees ~${money2(fees(p))} · profit <b class="${m >= 0 ? "up" : "down"}">${money2(+m.toFixed(2))}</b>`; };
        $("#rnF", r).onsubmit = async (e) => {
          e.preventDefault(); if (busy) return; const p = num($("#rnP", r).value), who = $("#rnW", r).value.trim() || null, b = $("#rnF button", r); if (!(p > 0)) return say("Type what it sold for.", true);
          busy = true; b.disabled = true;
          try {
            const sale = { price: p, on: sh.platform || "whatnot", fees: fees(p), show: sh.id, buyer: who }; const { row, kept } = await sellOne(i, sale, Date.now() - saleMiss < 60000 ? 3000 : 8000);
            // Update what's on screen right away: reloading a big inventory between lots is too slow for a live show.
            const live = items.find((y) => y.id === i.id) || i;   // a refresh may have swapped the list while you were typing
            Object.assign(live, row, { profit: +(p - fees(p) - (Number(row?.ship_cost ?? i.ship_cost) || 0) - (i.cost || 0) * (i.qty || 1)).toFixed(2) }); Object.assign(x.si, { sold_price: p, buyer: who });
            if (!kept) { closeListings([i.id]); sendWaiting(); } stamp(live, who); last = live; passed.delete(i.id); navigator.vibrate?.(20); go(nextUp(rows().map(asRow), x.si.position ?? 0, passed), 3000); $("#rnP", r)?.focus(); if (kept) say("Not sent yet. Sale saved on this phone, it goes in by itself.", true);
          } catch (err) { b.disabled = false; say("Not saved: " + plainErr(err.message), true); } finally { busy = false; }
        };
        $("#rnK", r).onclick = () => { passed.add(i.id); go(nextUp(rows().map(asRow).filter((y) => y.id !== i.id || left === 1), x.si.position ?? 0, passed)); };
        $("#rnS", r).onclick = async () => { const on = !streaming(); localStorage.setItem(K, on ? "1" : "0"); const p = $("#rnP", r).value, w = $("#rnW", r).value; paint(); $("#rnP", r).value = p; $("#rnW", r).value = w; if (on) send(); else { say("Off the stream."); be.liveClear?.(); } };
      }
      if ($("#rnU", r)) $("#rnU", r).onclick = async (e) => { e.target.disabled = true; const i = last; try {
        const w = sales().list().find((y) => y.id === i.id);   // still waiting on this phone
        if (w?.clash) { sales().drop(i.id); drawSaleBar(); last = null; paint(); return say("That one was sold somewhere else, so it stays sold.", true); }
        if (w) { w.maybe ? sales().mark(i.id, { undo: true, undoAt: Date.now() }) : sales().drop(i.id); drawSaleBar(); sendWaiting(); }   // it may have reached the server: that gets checked, and only our own sale is taken back
        else try { await inTime(be.updateShowItem(sh.id, i.id, { sold_price: null, buyer: null }), 6000); await inTime(putBack(i), 6000); }
        catch (x) { if (!netDown(x.message) || !be.unsell) throw x; sales().add({ id: i.id, price: Number(i.sold_price), show: sh.id, title: englishTitle(i), undo: true, undoAt: Date.now(), maybe: true }); }   // no signal: taken back as soon as there is
        Object.assign(items.find((y) => y.id === i.id) || i, { status: "in_hand", sold_price: null, sold_on: null, sold_at: null, fees: null, ship_cost: null, profit: null }); const si = sh.show_items.find((y) => y.item_id === i.id); if (si) Object.assign(si, { sold_price: null, buyer: null }); last = null; go({ id: i.id, pos: si?.position ?? 0 }); say("Taken back."); } catch (x) { e.target.disabled = false; say(plainErr(x.message), true); } };
      if ($("#rnPk", r)) $("#rnPk", r).onclick = async () => { closeSheet(); await refresh(); packSheet(sh.id); };
      $("#rnX", r).onclick = closeSheet;
    };
    // A sale kept on this phone turned out to be sold somewhere else: it comes off the total now, and what you're typing stays.
    const told = new Set(); clashed = () => { const off = heldSales().filter((e) => e.clash && !told.has(e.id)).map((e) => { told.add(e.id); return sh.show_items.find((y) => y.item_id === e.id && y.sold_price != null && Number(y.sold_price) === Number(e.price)); }).filter(Boolean); if (!off.length) return;
      const names = off.map((y) => englishTitle(items.find((i) => i.id === y.item_id) || {})).filter(Boolean); for (const y of off) Object.assign(y, { sold_price: null, buyer: null }); if (off.some((y) => y.item_id === last?.id)) last = null;
      const p = $("#rnP", r)?.value || "", w = $("#rnW", r)?.value || "", at = document.activeElement?.id; paint(); if ($("#rnP", r)) { $("#rnP", r).value = p; $("#rnW", r).value = w; if (at === "rnP" || at === "rnW") $("#" + at, r).focus(); }
      say(`${names.join(", ") || "One"} was already sold somewhere else, so it's off this total.`, true);
      const ids = new Set(off.map((y) => y.item_id)), typing = () => ($("#rnP", r)?.value || "") + ($("#rnW", r)?.value || ""), now = typing();   // sold in this same show by the other device: that sale counts
      Promise.all([be.shows(storeId), be.items(storeId)]).then(([l, all]) => { const f = l.find((x) => x.id === sh.id); let got = 0;
        for (const y of all) if (ids.has(y.id)) { const m = items.find((i) => i.id === y.id); if (m) for (const k of ["status", "sold_price", "sold_on", "sold_at", "fees", "ship_cost", "profit"]) if (k in y) m[k] = y[k]; }   // and what it really sold for, or the profit stays wrong
        for (const y of f?.show_items || []) if (ids.has(y.item_id) && y.sold_price != null) { const m = sh.show_items.find((z) => z.item_id === y.item_id); if (m && m.sold_price == null) { Object.assign(m, { sold_price: y.sold_price, buyer: y.buyer }); got++; } } if (got && open && typing() === now) paint(); }).catch(() => {}); };
    addEventListener("vd-clash", clashed); paint(); send();
  }, { onGone: () => { open = running = false; clearTimeout(wait); removeEventListener("vd-clash", clashed); if (be.livePush && localStorage.getItem(K) !== "0") be.liveClear?.(); }, onClose: () => refresh() });
}
// The wheel landed on a stack: tap it, viewers see which numbers are left, tap the one the winner calls. That logs it for packing too.
async function pickBoard() {
  let p = await be.picksGet(storeId), k = p.show, edit = !p.stacks.length, busy = false; const K = "vd_pick_stream", live = () => localStorage.getItem(K) !== "0";
  let list = p.stacks.length ? p.stacks.map((x) => ({ name: x.name, n: x.n })) : [{ name: "Packs", n: 60 }, { name: "Raw cards", n: 100 }];
  let line = Promise.resolve(), oops = () => {}; const go = (f) => (line = line.then(f).catch((e) => oops(e)));   // one after another, so a quick tap is never dropped
  openSheet("", (r) => { stayAwake(); let who = ""; oops = (e) => say(plainErr(e.message), true);
    const say = (t, bad) => { const m = $("#pkM", r); if (m) { m.textContent = t; m.classList.toggle("bad", !!bad); } };
    const paint = () => {
      const x = p.stacks[k], gone = new Map(x?.took || []);
      r.querySelector("#pkB").innerHTML = edit ? `<div class="cpnote">One line for each stack with numbers on it.</div><div>${list.map((y, i) => `<div class="nmrow"><input class="in" data-nn="${i}" value="${esc(y.name)}" aria-label="Stack name" maxlength="60"><input class="in num" data-nc="${i}" value="${y.n}" inputmode="numeric" aria-label="How many"><button class="wx" data-nx="${i}" aria-label="Remove this stack">✕</button></div>`).join("")}</div><button class="linkish" id="pkA">+ Add a stack</button><button class="btn" id="pkOk">Save stacks</button><div class="cpnote" id="pkM" role="status"></div>`
        : `<div class="chips pkc">${p.stacks.map((y, i) => `<button class="chip ${i === k ? "on" : ""}" data-k="${i}" aria-pressed="${i === k}">${esc(y.name)} <b class="num">${y.n - y.took.length}</b></button>`).join("")}</div>
          ${x ? `<form class="pkf" id="pkF"><input class="in" id="pkW" placeholder="Buyer" aria-label="Buyer" value="${esc(who)}" list="pkL" autocomplete="off" autocapitalize="none"><datalist id="pkL">${[...new Set(p.stacks.flatMap((y) => y.took.map((t) => t[1])).filter(Boolean))].map((n) => `<option value="${esc(n)}">`).join("")}</datalist><input class="in num" id="pkN" inputmode="numeric" placeholder="#" aria-label="Number they picked" autocomplete="off"><button class="btn">Log it</button></form>` : ""}
          <div class="cpnote" id="pkM" role="status">${x ? "Type the buyer, then tap or type their number." : "Tap the stack the wheel landed on."}</div>
          ${x ? `<div class="spgrid">${Array.from({ length: x.n }, (_, i) => `<button data-n="${i + 1}" class="${gone.has(i + 1) ? "tk" : ""}" aria-label="${i + 1}${gone.has(i + 1) ? ", taken" : ""}">${i + 1}</button>`).join("")}</div>` : ""}
          <div class="ovbtn"><button class="btn ghost ${live() ? "on" : ""}" id="pkS" aria-pressed="${live()}">${live() ? "Stream: on" : "Stream: off"}</button><button class="btn ghost" id="pkE">Change stacks</button></div>`;
      if (edit) {
        $$("[data-nn]", r).forEach((e) => (e.oninput = () => { list[e.dataset.nn].name = e.value; })); $$("[data-nc]", r).forEach((e) => (e.oninput = () => { list[e.dataset.nc].n = e.value; })); $$("[data-nx]", r).forEach((e) => (e.onclick = () => { list.splice(+e.dataset.nx, 1); paint(); }));
        $("#pkA", r).onclick = () => { list.push({ name: "Packs", n: 50 }); paint(); };
        $("#pkOk", r).onclick = () => { const ok = cleanStacks(list); if (!ok.length) return say("Add a stack first.", true); if (new Set(ok.map((y) => y.name)).size < ok.length) return say("Two stacks have the same name. Give each its own.", true);
          const lost = p.stacks.filter((y) => y.took.length && !ok.some((z) => z.name === y.name && z.n >= Math.max(...y.took.map((t) => t[0])))); if (lost.length && !confirm(`${lost.map((y) => y.name).join(" and ")}: numbers already picked there will be forgotten. Go on?`)) return;
          p = { ...p, stacks: ok.map((y) => ({ ...y, took: (p.stacks.find((z) => z.name === y.name)?.took || []).filter((t) => t[0] <= y.n) })) }; k = -1; edit = false; paint(); go(async () => { p = await be.picksSet(ok, storeId); }); };
        return;
      }
      $$("[data-k]", r).forEach((b) => (b.onclick = () => { if (busy) return; const to = +b.dataset.k === k ? -1 : +b.dataset.k; k = to; paint(); if (live()) go(async () => { const q = await be.picksShow(to, storeId); p = q; if (k === to) say(!q.sent ? "No connection: viewers can't see it yet." : to < 0 ? "Off the stream." : "On stream. Type the buyer, then tap or type their number.", !q.sent); }); }));
      if ($("#pkW", r)) { $("#pkW", r).oninput = (e) => { who = e.target.value; };
        $("#pkF", r).onsubmit = (e) => { e.preventDefault(); const v = $("#pkN", r).value.trim().replace(/^#/, ""), b = /^\d+$/.test(v) && $(`.spgrid [data-n="${+v}"]`, r); if (!v) return $("#pkN", r).focus(); if (!b) return say(`${x.name} goes from 1 to ${x.n}.`, true); b.click(); }; }
      $$("[data-n]", r).forEach((b) => (b.onclick = () => { if (busy) return; const n = +b.dataset.n; if (gone.has(n)) return say(`#${n} is taken${gone.get(n) ? " by " + gone.get(n) : ""}.`, true); if (!who.trim() && !confirm(`No buyer typed. Give away #${n} without a name?`)) return $("#pkW", r).focus();
        busy = true; b.classList.add("tk"); say("Logging…"); const by = who.trim(), name = x.name, at = k; go(async () => { try { p = await be.pickTake(at, n, by, storeId, !live()); who = ""; k = -1; } finally { busy = false; if ($("#pkB", r)) paint(); } say(`${name} #${n}${by ? " for " + by : ""}. Logged.${p.sent ? "" : " No connection: the stream catches up."}`, !p.sent); navigator.vibrate?.(20); }); }));
      $("#pkS", r).onclick = () => { const on = !live(); localStorage.setItem(K, on ? "1" : "0"); paint(); go(async () => { p = await be.picksShow(on ? k : -1, storeId); }); };
      $("#pkE", r).onclick = () => { list = p.stacks.map((y) => ({ name: y.name, n: y.n })); edit = true; paint(); };
    };
    r.innerHTML = `<h3>Winner picks a number</h3>${isStaff() ? `<div class="cpnote">You're signed in as staff: spots you log show on the stream but stay on this device. Log the whole show here, or ask the owner to make you an admin.</div>` : ""}<div id="pkB"></div><button class="btn ghost" id="pkX">Back to live controls</button>`;
    $("#pkX", r).onclick = () => livePad(); paint();
  }, { onGone: () => { oops = () => {}; go(async () => { if ((await be.picksGet(storeId)).show >= 0) await be.picksShow(-1, storeId); }); } });   // after any tap still on its way
}
// Every spot on the wheel: taken ones crossed off, open ones tap to log. Below it, what each buyer is owed, ready to copy for packing.
async function spotBoard() {
  const s = await be.overlayGet(storeId), list = await be.pullsGet(storeId), taken = new Map(list.filter((p) => p.spot > 0).map((p) => [Number(p.spot), p])), total = Math.max(s.spots?.total || 0, ...taken.keys(), 0), B = byBuyer(list);
  const what = (p) => `${p.spot != null ? "#" + p.spot + " " : ""}${p.card || "Base pull"}`;
  openSheet(`<div class="lphead"><h3>Spot board</h3><span>${total ? `<b class="num">${s.spots ? s.spots.left : total - taken.size}</b> of ${total} left` : ""}</span></div>
    ${total ? `<div class="spgrid">${Array.from({ length: total }, (_, i) => { const p = taken.get(i + 1); return `<button data-n="${i + 1}" ${p ? `class="tk${p.hit ? " hit" : ""}" title="${esc(what(p) + (p.by ? " · " + p.by : ""))}"` : ""}>${i + 1}</button>`; }).join("")}</div><div class="cpnote" id="spM" role="status">Tap an open number to log it, or a crossed-off one to see who has it.</div>` : `<div class="cpnote">Set how many spots your wheel has first: Back to live controls, then Set spots.</div>`}
    ${B.length ? `<div class="sec-t">Who got what</div>${B.map((b) => `<div class="spwho"><b>${esc(b.who || "No name yet")}</b><span>${packLines(b.got).map((x) => esc(x.text)).join("<br>")}</span></div>`).join("")}<button class="btn" id="spC">Pack orders</button>` : ""}
    <button class="btn ghost" id="spB">Back to live controls</button>`, (r) => {
    $$("[data-n]", r).forEach((x) => (x.onclick = async () => { const n = +x.dataset.n, p = taken.get(n); if (p) { $("#spM", r).textContent = `${what(p)}${p.by ? " · " + p.by : ""}`; return; } await livePad(); const f = $("#lpN"); if (f) { f.value = n; $("#lpB").focus(); } }));
    if ($("#spC", r)) $("#spC", r).onclick = () => wheelPack();
    $("#spB", r).onclick = () => livePad();
  });
}
// After a wheel: one box per buyer, picked numbers grouped by stack, tick each line when it's in. Ticks stay on this device; anything logged later comes up unticked.
async function wheelPack(sh = null) {
  const list = await be.pullsGet(storeId), pk = sh && (await be.picksGet?.(storeId)); if (sh && pk?.wheel && pk.wheel !== sh.id) return toast("A newer wheel is on the spot board now, so this one's packing list is gone.", 6000);
  if (!list.length) return toast("No spots logged yet. Log them in Live controls.");
  const K = "vd_wpacked_" + storeId, done = new Set((() => { try { return JSON.parse(localStorage.getItem(K)) || []; } catch { return []; } })()), B = byBuyer(list).map((b) => ({ ...b, lines: packLines(b.got) })), ok = (x) => x.ids.every((i) => done.has(i));
  openSheet(`<div class="lphead"><h3>Pack orders</h3><span id="pkN"></span></div><div class="cpnote">Tick each line when it's in the box. Match the cert on each slab.</div>${B.length > 8 ? `<input class="in" id="pkQ" type="search" placeholder="Find a buyer" aria-label="Find a buyer" autocomplete="off" autocapitalize="none" style="margin-top:8px">` : ""}
    ${B.map((b, k) => `<div class="pkbox" data-b="${k}"><div class="pkhd"><b>${b.who ? "@" + esc(b.who) : "No name yet"}</b><span>${b.got.length} spot${b.got.length > 1 ? "s" : ""}</span></div>${b.lines.map((x, j) => `<label class="pkrow wp"><input type="checkbox" data-p="${k}.${j}" ${ok(x) ? "checked" : ""}><span>${x.nums.length ? `${x.nums.length > 1 ? x.nums.length + " × " : ""}${esc(x.name)}<small>${x.nums.map((n) => "#" + n).join(", ")}</small>` : `${esc(x.name)}${x.spot != null ? `<small>Spot ${x.spot}</small>` : ""}`}</span></label>`).join("")}</div>`).join("")}
    <button class="btn" id="pkC">Copy the list</button>`, (r) => {
    const count = () => { const left = B.filter((b) => !b.lines.every(ok)).length; $("#pkN", r).innerHTML = left ? `<b class="num">${left}</b> of ${B.length} to pack` : "All packed ✓"; $$(".pkbox", r).forEach((el, k) => el.classList.toggle("ok", B[k].lines.every(ok))); };
    $$("[data-p]", r).forEach((e) => (e.onchange = () => { const [k, j] = e.dataset.p.split("."); B[k].lines[j].ids.forEach((i) => (e.checked ? done.add(i) : done.delete(i))); const live = new Set(list.map((p, i) => p.id || "s" + (p.spot ?? i))); try { localStorage.setItem(K, JSON.stringify([...done].filter((i) => live.has(i)))); } catch { /* full: ticks last until this closes */ } count(); }));
    if ($("#pkQ", r)) $("#pkQ", r).oninput = (e) => { const q = e.target.value.trim().replace(/^@/, "").toLowerCase(); $$(".pkbox", r).forEach((el, k) => { el.hidden = !!q && !B[k].who.toLowerCase().includes(q); }); };
    $("#pkC", r).onclick = async () => { const t = B.map((b) => `${b.who || "No name"} (${b.got.length})\n${b.lines.map((x) => `  ${ok(x) ? "[x]" : "[ ]"} ${x.text}`).join("\n")}`).join("\n\n"); try { await navigator.clipboard.writeText(t); toast("Packing list copied"); } catch { prompt("Copy this list", t); } };
    count();
  });
}
// Online: one link in OBS (or any stream app with a browser source). Everything on it is switched from here, live.
async function overlaySheet() {
  await wheelOn(false);
  let url = await be.stageLink(storeId), s = await be.overlayGet(storeId), tall = localStorage.getItem("vd_ovshape") !== "wide";
  const TEST = { title: "Stormwing Holo", set: "Test card", number: "199/165", grader: "PSA", grade: "10", verified: true, price: 100, pop: { total: 1234, higher: 0 }, ladder: [{ label: "Raw", price: 20 }, { label: "PSA 9", price: 45 }, { label: "PSA 10", price: 100, now: true }] };
  const SEG = (k, list) => `<div class="chips ovseg">${list.map(([v, l]) => `<button class="chip ${String(s[k]) === String(v) ? "on" : ""}" data-k="${k}" data-v="${v}">${l}</button>`).join("")}</div>`;
  const SW = (k, l, sub) => `<label class="ovsw"><span>${l}${sub ? `<small>${sub}</small>` : ""}</span><input type="checkbox" role="switch" data-sw="${k}" ${(k === "guide" ? s.guide > Date.now() : s[k]) ? "checked" : ""}></label>`;
  openSheet("", (r) => {
    const b = $("#sheetBody") || r, msg = (t, bad) => { const m = $("#ovM", b); if (m) { m.textContent = t; m.classList.toggle("bad", !!bad); } };
    const tell = (event, payload) => $("#ovF", b)?.contentWindow?.postMessage({ event, payload }, location.origin);
    const mirror = async () => { tell("setup", forSetup(s)); tell("board", forBoard(await be.chaseGet(storeId))); tell("pulls", { list: forPulls(await be.pullsGet(storeId)) }); };
    const put = async (patch) => { s = await be.overlaySave(patch, storeId); tell("setup", forSetup(s)); if (!s.sent) msg("Saved, but it didn't reach the stream. Check your internet.", true); else msg(""); };
    const ping = async () => { const d = $("#ovOn", b); if (!d) return; const on = await be.overlayPing(storeId).catch(() => false); if (!d.isConnected) return; d.textContent = on ? "Overlay is on in your stream app" : "Overlay isn't open in your stream app yet"; d.classList.toggle("ok", on); };
    const draw = () => {
      b.innerHTML = `<h3 style="margin:0 0 2px">Stream overlay</h3><div class="ovst" id="ovOn">Checking…</div>
        <div class="ovtwo"><div class="ovL"><div class="ovprev ${tall ? "" : "wide"}"><iframe id="ovF" title="What viewers see" src="overlay.html?preview=1&k=preview" tabindex="-1"></iframe>${tall ? `<i class="ovchat">Chat and bids</i>` : ""}</div>
        <div class="chips ovseg" style="justify-content:center"><button class="chip ${tall ? "on" : ""}" data-shape="tall">Tall (Whatnot, TikTok)</button><button class="chip ${tall ? "" : "on"}" data-shape="wide">Wide (YouTube, eBay)</button></div>
        <div class="ovbtn"><button class="btn sec" id="ovT">Show a test card</button><button class="btn sec" id="ovH">Show a test hit</button><button class="btn ghost" id="ovX" style="grid-column:1/-1">Clear the card</button></div>
        <div class="cpnote" id="ovM" role="status"></div></div><div>
        ${SW("card", "Card you scan")}${SW("price", "Show its price", "Cards in a wheel never show one")}${SW("board", "Chase cards", "From your chase board")}${SW("pulls", "Recent pulls")}${SW("sound", "Sound on a hit")}${SW("pause", "Hide everything", "Clears the whole overlay until you turn it off")}
        <div class="field"><label for="ovB">Message on screen</label><input class="in" id="ovB" maxlength="90" value="${esc(s.banner)}" placeholder="Giveaway at 100 viewers"></div>
        <div class="field"><label for="ovTl">Countdown</label><div class="ovrow"><input class="in" id="ovTl" maxlength="24" value="${esc(s.label)}" placeholder="Next break"><input class="in" id="ovTm" inputmode="decimal" placeholder="Min" aria-label="Minutes"><button class="btn sm" id="ovTg">${s.ends > Date.now() ? "Stop" : "Start"}</button></div></div>
        <div class="field"><label for="ovSp">Wheel spots</label><div class="ovrow"><input class="in" id="ovSl" inputmode="numeric" value="${s.spots?.left ?? ""}" placeholder="Left" aria-label="Spots left"><input class="in" id="ovSp" inputmode="numeric" value="${s.spots?.total ?? ""}" placeholder="Total"><button class="btn sm" id="ovSg">Set</button></div><div class="cpnote">Goes down by one each time you log a pull. Leave empty to hide it.</div></div>
        <div class="field"><label for="ovBr">Your shop name on stream</label><input class="in" id="ovBr" maxlength="30" value="${esc(s.brand)}" placeholder="${esc(stores.find((x) => x.id === storeId)?.name || "Shop name")}"></div>
        <div class="field"><label>Your color</label><div class="ovcol">${[["", "#e2b84d", "Gold"], ["#a78bfa", "#a78bfa", "Purple"], ["#38bdf8", "#38bdf8", "Blue"], ["#34d27f", "#34d27f", "Green"], ["#ff6b6b", "#ff6b6b", "Red"], ["#ff8ad1", "#ff8ad1", "Pink"], ["#ffffff", "#ffffff", "White"]].map(([v, c, l]) => `<button data-col="${v}" style="background:${c}" aria-label="${l}" aria-pressed="${s.color === v}"></button>`).join("")}<input type="color" id="ovCo" aria-label="Pick any color" value="${s.color || "#e2b84d"}"></div></div>
        <div class="field"><label>Card style</label>${SEG("style", [["full", "Full card"], ["tag", "Small price tag"]])}</div>
        <div class="field"><label>Where</label>${SEG("pos", [["", "Auto"], ["tl", "Top left"], ["tr", "Top right"], ["bl", "Lower left"], ["br", "Lower right"]])}</div>
        <div class="field"><label>Size</label>${SEG("size", [[0.8, "Small"], [1, "Normal"], [1.2, "Big"], [1.4, "Huge"]])}</div>
        <div class="field"><label>Card stays up</label>${SEG("hide", [[10, "10 sec"], [20, "20 sec"], [45, "45 sec"], [0, "Until I clear it"]])}</div>
        ${SW("guide", "Phone check", "Puts numbered lines on the stream for 5 minutes. Look at your show on your phone and see which lines the chat and buttons cover")}
        <div class="grid2"><div class="field"><label for="ovA">Start below line</label><input class="in num" id="ovA" inputmode="numeric" value="${s.top ?? ""}" placeholder="Auto"></div><div class="field"><label for="ovZ">Stay above line</label><input class="in num" id="ovZ" inputmode="numeric" value="${s.stop ?? ""}" placeholder="Auto"></div></div>
        <h4 style="margin:20px 0 6px">Put it on your stream (once)</h4>
        <input class="in" id="ovU" readonly aria-label="Your overlay link" value="${esc(url)}"><button class="btn" id="ovC" style="margin-top:8px">Copy link</button>
        <ol class="ovsteps"><li>On your streaming computer, sign in at vaultdeckstcg.com/app and copy this link there</li><li>In OBS: Sources → + → Browser, paste it</li><li>Tall stream: width 1080, height 1920. Wide: 1920 by 1080</li></ol>
        <div class="cpnote">Keep the link private: anyone with it can see and change what's on your overlay. To run it from OBS: Docks → Custom Browser Docks, and paste <b>${esc(url.split("overlay.html")[0])}?live</b>. <button class="linkish" id="ovNew" style="display:inline;padding:0;width:auto">Get a new link</button></div></div></div>`;
      const f = $("#ovF", b), size = () => { const w = tall ? 1080 : 1920, h = tall ? 1920 : 1080, box = f.parentElement; f.width = w; f.height = h; f.style.transform = `scale(${box.clientWidth / w})`; };
      size(); f.onload = () => { size(); mirror().then(() => { if (s.card && !s.pause) tell("card", TEST); }); };
      $$("[data-shape]", b).forEach((x) => (x.onclick = () => { tall = x.dataset.shape === "tall"; localStorage.setItem("vd_ovshape", tall ? "tall" : "wide"); draw(); }));
      $$("[data-sw]", b).forEach((x) => (x.onchange = async () => { await put({ [x.dataset.sw]: x.dataset.sw === "guide" ? (x.checked ? Date.now() + 300000 : 0) : x.checked }); if (["card", "price", "pause"].includes(x.dataset.sw) && s.card && !s.pause) tell("card", TEST); if (x.dataset.sw === "board" && x.checked) { tell("card", {}); if (!(await be.chaseGet(storeId)).items.length) msg("Your chase board is empty. Add cards in Shows → Chase board."); } if (x.dataset.sw === "pulls" && x.checked && !(await be.pullsGet(storeId)).length) msg("No pulls logged yet. They show up as you log them."); }));
      $$("[data-k]", b).forEach((x) => (x.onclick = async () => { await put({ [x.dataset.k]: x.dataset.v }); $$(`[data-k="${x.dataset.k}"]`, b).forEach((y) => y.classList.toggle("on", y === x)); if (s.card && !s.pause) tell("card", TEST); }));
      for (const [id, k] of [["#ovA", "top"], ["#ovZ", "stop"]]) $(id, b).onchange = async (e) => { const v = e.target.value.trim(); await put({ [k]: v === "" ? null : v }); e.target.value = s[k] ?? ""; };
      const paintCol = async (v) => { await put({ color: v }); $$("[data-col]", b).forEach((y) => y.setAttribute("aria-pressed", y.dataset.col === s.color)); $("#ovCo", b).value = s.color || "#e2b84d"; };
      $$("[data-col]", b).forEach((x) => (x.onclick = () => paintCol(x.dataset.col))); $("#ovCo", b).onchange = (e) => paintCol(e.target.value);
      $("#ovBr", b).onchange = async (e) => { await put({ brand: e.target.value.trim() }); e.target.value = s.brand; };
      $("#ovB", b).onchange = async (e) => { await put({ banner: e.target.value }); if (s.banner && !forSetup(s).banner) msg("Not shown: with a wheel on screen, viewers can't be told a price, value, floor or average.", true); };
      $("#ovTl", b).onchange = async (e) => { await put({ label: e.target.value }); if (s.label && !forSetup(s).label) msg("Not shown: with a wheel, viewers can't be told a price, value, floor or average.", true); };
      $("#ovTg", b).onclick = async (e) => { const m = parseFloat($("#ovTm", b).value), run = s.ends > Date.now(); if (!run && !(m > 0)) return msg("Type how many minutes.", true); await put({ label: $("#ovTl", b).value, ends: run ? 0 : Date.now() + Math.min(m, 1440) * 60000 }); e.target.textContent = run ? "Start" : "Stop"; };
      $("#ovSg", b).onclick = async () => { const n = parseInt($("#ovSp", b).value, 10), l = parseInt($("#ovSl", b).value, 10); await put({ spots: n > 0 ? { total: n, left: Number.isFinite(l) ? l : n } : null }); $("#ovSl", b).value = s.spots?.left ?? ""; };
      $("#ovT", b).onclick = async () => { msg("Sending…"); tell("card", s.price ? TEST : { ...TEST, price: null, ladder: null }); if (s.pause || !s.card) return msg(s.pause ? "Turn off Hide everything first." : "Turn on Card you scan first.", true); try { const x = await be.livePush(TEST, storeId); msg(x.shown ? "It's on your stream." : "Sent, but the overlay isn't open. Add the link in OBS, then try again.", !x.shown); ping(); } catch (e) { msg(e.message, true); } };
      $("#ovH", b).onclick = async () => { const x = { title: "Test hit", items: [{ id: "t", title: "Stormwing Holo", hit: true, hit_by: "a lucky winner" }], just_hit: "t" }; tell("board", x); const sent = await be.overlayHit(storeId, x); msg(s.pause ? "Turn off Hide everything first." : sent ? "Watch for the HIT on your stream." : "That didn't reach the stream. Check your internet.", s.pause || !sent); setTimeout(() => mirror(), 3000); };
      $("#ovX", b).onclick = async () => { tell("card", {}); const ok = await be.liveClear(); msg(ok === false ? "That didn't reach the stream. Check your internet." : "Cleared.", ok === false); };
      $("#ovNew", b).onclick = async () => { if (!confirm("Get a new link? The one in OBS stops working and you'll paste the new one.")) return; url = await be.overlayNewLink(storeId); draw(); toast("New link ready. Paste it in OBS"); };
      $("#ovC", b).onclick = async () => { try { await navigator.clipboard.writeText(url); toast("Copied"); } catch { $("#ovU", b).select(); toast("Press and hold the link to copy it"); } };
      ping();
    };
    draw();
  });
}
function newShowSheet(addIds = []) {
  openSheet(`<h3>New show</h3>
    <div class="field"><label>Name</label><input class="in" id="nsN" placeholder="Sunday night vintage wheel"></div>
    <div class="grid2"><div class="field"><label>Platform</label><select class="in" id="nsP">${["whatnot", "tiktok", "instagram", "facebook", "youtube", "other"].map((p) => `<option value="${p}">${{ tiktok: "TikTok", youtube: "YouTube" }[p] || p[0].toUpperCase() + p.slice(1)}</option>`).join("")}</select></div>
      <div class="field"><label>Format</label><select class="in" id="nsF">${["auction", "wheel", "break", "buy_now", "mixed"].map((p) => `<option value="${p}">${p === "buy_now" ? "Buy now" : p[0].toUpperCase() + p.slice(1)}</option>`).join("")}</select></div></div>
    <div class="field"><label>When</label><input class="in" id="nsW" type="datetime-local"></div>
    <button class="btn" id="nsGo">Create show</button>`, (r) => {
    let sh;   // made already but adding the items failed: the next tap reuses it instead of making a second show
    $("#nsGo", r).onclick = async (e) => { const go = e.target; go.disabled = true; try {
      const name = $("#nsN").value.trim() || "Untitled show";
      sh ||= await be.createShow(storeId, { name, platform: $("#nsP").value, format: $("#nsF").value, starts_at: $("#nsW").value ? new Date($("#nsW").value).toISOString() : null });
      if (addIds.length) toast(await addToShowOk({ id: sh.id, format: $("#nsF").value }, addIds, 0));
      closeSheet(); openShowId = sh.id; await refresh();
      } catch (x) { go.disabled = false; toast(plainErr(x.message)); }
    };
  });
}
// Prizes from this wheel that inventory still says you have.
const wheelLeft = (sh) => showTotals(sh).its.filter((x) => x.si.sold_price == null && ["in_hand", "listed", "reserved"].includes(x.it.status));
async function finishWheel(sh) {
  const DK = "vd_wheeldone_" + sh.id, held = (() => { try { return JSON.parse(localStorage.getItem(DK)); } catch { return null; } })(); if (held) { const d = W.addDone(sh.wheel?.done, held); if (d) sh.wheel = { ...sh.wheel, done: d } }   // last time's part never reached the server: added to what other devices recorded since
  const rows = wheelLeft(sh), was = sh.wheel?.done, c = sh.wheel?.cfg || {}, f = sh.wheel?.fees || {}, b = await be.chaseGet?.(storeId).catch(() => null), up = new Set((b?.items || []).some((x) => x.hit) ? b.items.filter((x) => !x.hit && x.item_id).map((x) => x.item_id) : []);
  // Numbers picked on stream say how many of each stack really went out.
  const pn = was ? null : await be.picksGet?.(storeId).catch(() => null), pk = new Map((pn?.wheel === sh.id ? pn.stacks : []).map((x) => [x.name, x.took.length])), used = [...pk.values()].some(Boolean);
  const out = rows.map(({ si, it }) => { const n = siUnits(si, it).units, nm = (t) => cleanStacks([{ name: t, n: 1 }])[0].name, own = nm(W.unitTitle(it, englishTitle(it))), k = pk.has(own) ? own : nm(englishTitle(it)); if (!used || n < 2 || !pk.has(k)) return n; const g = Math.min(n, pk.get(k)); pk.set(k, pk.get(k) - g); return g; }); if (was?.todo) if (Object.keys(was.todo).length) rows.forEach(({ it }, k) => { out[k] = Math.min(out[k], was.todo[it.id] || 0); });   // what didn't save last time
  const costs = (t) => t * ((num(f.fee_pct) ?? 8) + (num(f.proc_pct) ?? 2.9)) / 100 + (was ? was.owed || 0 : 1) * ((c.spots || 0) * ((num(f.proc_fixed) ?? 0.3) + (num(c.supplies) || 0)) + (c.binders || 0) * (num(c.binderCost) || 0) + (num(c.extra) || 0));
  openSheet(`<h3>Finish this wheel</h3><div class="cpnote">Takes the prizes that went out off your inventory and splits what the wheel made across them. Untick anything you still have.${was ? ` You already recorded ${money2(was.took)} for this wheel, so only put in what's new.` : ""}</div>
    <div class="grid2" style="margin-top:10px"><div class="field"><label>Wheel took in $</label><input class="in num" id="fwT" inputmode="decimal" value="${Math.max(0, +((c.spots || 0) * (c.price || 0) - (was?.took || 0)).toFixed(2)) || (was ? 0 : "")}"></div>
      <div class="field"><label>Fees, supplies, ads $</label><input class="in num" id="fwF" inputmode="decimal"></div></div>
    <div id="fwL">${rows.map(({ si, it }, k) => { const u = siUnits(si, it); return `<label class="fwrow"><input type="checkbox" data-k="${k}" ${up.has(it.id) || !out[k] ? "" : "checked"}><span>${esc(englishTitle(it))}<small>${esc([it.sku, u.u.broken ? "packs" : "", out[k] < u.units ? `${out[k]} of ${u.units} picked on stream` : "", up.has(it.id) ? "still on your chase board" : ""].filter(Boolean).join(" · "))}</small></span>${u.units > 1 ? `<input class="in num" data-n="${k}" inputmode="numeric" value="${out[k] || u.units}" aria-label="How many went out">` : ""}</label>`; }).join("")}</div>
    <div class="note" id="fwM" role="status"></div><button class="btn" id="fwGo">Take them out</button>`, (r) => {
    let typed = false; const plan = () => W.settle(rows.map(({ si, it }, k) => ({ id: it.id, qty: it.qty, u: siUnits(si, it).u, gone: $(`[data-k="${k}"]`, r).checked ? num($(`[data-n="${k}"]`, r)?.value ?? 1) : 0 })), num($("#fwT", r).value) || 0, num($("#fwF", r).value) || 0);
    const calc = () => { if (!typed) $("#fwF", r).value = costs(num($("#fwT", r).value) || 0).toFixed(2); const p = plan(), loose = p.reduce((a, x) => a + x.loose, 0), cost = p.reduce((a, x) => { const { si, it } = rows.find((y) => y.it.id === x.id); return a + (siUnits(si, it).u.unitCost ?? 0) * x.gone; }, 0), made = (num($("#fwT", r).value) || 0) - (num($("#fwF", r).value) || 0) - cost;
      $("#fwM", r).innerHTML = p.length ? `${p.reduce((a, x) => a + x.gone, 0)} prizes out · profit <b class="${made >= 0 ? "up" : "down"}">${money2(+made.toFixed(2))}</b>${loose ? ` · ${loose} loose packs left over, add them back if you keep them` : ""}` : "Nothing ticked."; $("#fwGo", r).disabled = !p.length; };
    r.oninput = (e) => { if (e.target.id === "fwF") typed = true; calc(); }; calc();
    $("#fwGo", r).onclick = async () => { const p = plan(), go = $("#fwGo", r); if (!(num($("#fwT", r).value) > 0) && !confirm("Record this wheel as taking in $0?")) return; if (navigator.onLine === false) return toast("No connection. Nothing was changed. Try again when you're back online.", 5000); go.disabled = true; let n = 0, took = 0, lost = 0; const bad = [], part = {}, todo = {}, all = p.reduce((a, x) => a + x.fees, 0);
      for (const x of p) { const it = rows.find((y) => y.it.id === x.id).it; go.textContent = `${++n} of ${p.length}…`;
        try { if (x.all) { await be.sellItem(x.id, { price: x.price, on: "whatnot", fees: x.fees, show: sh.id }); sales().drop(x.id); }
          else { await be.updateShowItem(sh.id, x.id, { units: x.gone, sold_price: x.price }); try { await be.updateItem(x.id, { qty: x.left }); } catch (e) { await be.updateShowItem(sh.id, x.id, { sold_price: null }).catch(() => {}); throw e; } part[x.id] = x.fees; } took += x.price; }
        catch (e) { bad.push(it.title); todo[x.id] = x.gone; lost += x.fees; } }
      const owed = (was ? was.owed || 0 : 1) * (all > 0 ? lost / all : 0), add = { parts: [...(held?.parts || (held ? [held] : [])), { id: crypto.randomUUID?.() || String(Math.random()), took: +took.toFixed(2), fees: part, todo, owed }] };
      if (bad.length < p.length || held) { if (bad.length < p.length) try { localStorage.setItem(DK, JSON.stringify(add)); } catch { /* full */ }   // nothing recorded: next time starts fresh
        const mine = bad.length < p.length ? add : held;
        for (let k = 0; k < 3; k++) try { const f = (await be.shows(storeId)).find((x) => x.id === sh.id)?.wheel || sh.wheel; await be.updateShow(sh.id, { wheel: { ...f, done: W.addDone(f.done, mine) } }); localStorage.removeItem(DK); break; } catch { await new Promise((ok) => setTimeout(ok, 1500)); }   // kept here until it's in, so the next close-out doesn't count the money twice
      }
      closeListings(p.filter((x) => x.all).map((x) => x.id));
      closeSheet(); await refresh(); toast(bad.length ? `${p.length - bad.length} taken out. ${bad.length} didn't save: open this again to retry` : `${p.length} taken out of inventory ✓`, bad.length ? 7000 : undefined); };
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
    ${sh.wheel?.summary ? `<div class="note" style="text-align:left">${sh.wheel.cfg.spots} spots × ${money2(sh.wheel.cfg.price)} · gross ${money(sh.wheel.summary.gross)} · net ${money(sh.wheel.summary.net)} · breakeven ${money2(+(sh.wheel.summary.breakeven || 0).toFixed(2))}/spot${sh.wheel.summary.gaps?.length ? " · still to buy: " + sh.wheel.summary.gaps.map((g) => g.count + " " + g.tier).join(", ") : ""}</div>` : ""}
    ${!sh.wheel && sh.format !== "wheel" && sh.status !== "done" && its.some((x) => x.it.status !== "sold") ? `<button class="btn" id="shRun">${ic("shows")}${t.soldN ? "Keep going" : "Run the show"}</button>` : ""}
    ${sh.wheel && sh.status !== "done" && be.stageLink ? `<button class="btn" id="shLive">${ic("live")}${sh.status === "live" ? "Live controls" : "Go live with this wheel"}</button>` : ""}
    ${!sh.wheel && t.soldN ? `<button class="btn sec" id="shPack">${ic("truck")}Pack orders</button>` : ""}
    <div class="grid2"><button class="btn ${!sh.wheel && its.length ? "sec " : ""}small" id="shAdd">${ic("plus")}Add items</button><button class="btn sec small" id="shCopy">${ic("doc")}Copy run sheet</button>
      <button class="btn sec small" id="shPick">${ic("check")}Pick list</button><button class="btn sec small" id="shCsv">${ic("doc")}Whatnot CSV</button></div>
    ${sh.wheel && sh.status === "done" && be.pullsGet ? `<button class="btn sec" id="shWp">${ic("box")}Pack orders</button>` : ""}
    ${sh.wheel && sh.status === "done" && wheelLeft(sh).length ? `<button class="btn ${sh.wheel.done ? "ghost small" : ""}" id="shFin">${ic("check")}${sh.wheel.done ? "Take out the rest" : "Take the prizes out of inventory"}</button>` : ""}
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
  if ($("#shLive")) $("#shLive").onclick = async (e) => { const b = e.currentTarget; b.disabled = true; try { if (sh.status === "live" || await wheelLive(sh)) await livePad(); } catch (x) { toast(plainErr(x.message)); } finally { b.disabled = false; } };
  $("#shSt").onchange = async (e) => { const v = e.target.value; await be.updateShow(sh.id, { status: v }); await refresh(); if (v === "done" && wheelLeft(sh).length) finishWheel(sh); };
  if ($("#shWp")) $("#shWp").onclick = () => wheelPack(sh);
  if ($("#shFin")) $("#shFin").onclick = () => finishWheel(sh);
  if ($("#shRun")) $("#shRun").onclick = async () => { if (sh.status === "planning") { try { await be.updateShow(sh.id, { status: "live" }); sh.status = "live"; } catch (e) { return toast(plainErr(e.message)); } } runShow(sh); };
  $("#shPack") && ($("#shPack").onclick = () => packSheet(sh.id));
  $("#shAdd").onclick = () => addItemsSheet(sh);
  $("#shPick").onclick = () => pickListSheet(sh);
  $("#shCsv").onclick = () => whatnotCsvSheet(sh);
  $("#shCopy").onclick = () => { navigator.clipboard?.writeText(its.map(({ si, it }, n) => `${n + 1}. ${listingTitle(it)}${si.start_bid ? " | start $" + si.start_bid : ""}`).join("\n")); toast("Run sheet copied"); };
  $("#shDel").onclick = async () => { if (isStaff()) return toast("Only the owner or an admin can delete a show."); if (!confirm("Delete this show? Items stay in inventory.")) return; await be.deleteShow(sh.id); openShowId = null; refresh(); };
  $$("#showsBox .sb").forEach((inp) => { inp.onclick = (e) => e.stopPropagation(); inp.onchange = () => be.updateShowItem(sh.id, inp.dataset.id, { start_bid: num(inp.value) }); });
  $$("#showsBox [data-rm]").forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); await be.removeFromShow(sh.id, b.dataset.rm); refresh(); }));
  $$("#showsBox .runrow").forEach((r) => (r.onclick = () => { const it = items.find((i) => i.id === r.dataset.id); if (it && it.status !== "sold") sellSheet(it, sh.id); else if (it) itemSheet(it.id); }));
}
// After an auction show: one block per buyer, where each card is, tick it when it's in the box. Ticks stay on this device.
function packSheet(id) {
  const sh = shows.find((x) => x.id === id); if (!sh) return;
  const K = "vd_packed_" + id, done = new Set((() => { try { return JSON.parse(localStorage.getItem(K)) || []; } catch { return []; } })());
  const rows = showTotals(sh).its.filter((x) => x.si.sold_price != null).sort((a, b) => a.si.position - b.si.position).map((x) => ({ by: x.si.buyer, spot: (x.si.position ?? 0) + 1, it: x.it, price: Number(x.si.sold_price) }));
  const B = byBuyer(rows), name = (i) => [englishTitle(i), i.grader && i.grade ? `${i.grader} ${i.grade}` : "", i.cert ? "#" + i.cert : ""].filter(Boolean).join(" ");
  openSheet(`<div class="lphead"><h3>Pack orders</h3><span id="pkN"></span></div><div class="cpnote">Match the cert on each slab before you seal the box.</div>
    ${B.map((b, k) => `<div class="pkbox" data-b="${k}"><div class="pkhd"><b>${b.who ? "@" + esc(b.who.replace(/^@/, "")) : "No name yet"}</b><span>${b.got.length} item${b.got.length > 1 ? "s" : ""} · ${money2(+b.got.reduce((a, g) => a + g.price, 0).toFixed(2))}</span></div>
      ${b.got.map((g) => `<label class="pkrow"><input type="checkbox" data-p="${esc(g.it.id)}" ${done.has(g.it.id) ? "checked" : ""}>${picOf(g.it) ? `<img src="${esc(picOf(g.it))}" alt="">` : `<span class="ph">${CAT[g.it.category]?.e || ""}</span>`}<span>${esc(name(g.it))}<small>${esc([g.it.sku, g.it.location].filter(Boolean).join(" · "))}</small></span></label>${b.who ? "" : `<input class="in pkwho" data-w="${esc(g.it.id)}" placeholder="Who bought it?" aria-label="Who bought ${esc(g.it.title)}" autocomplete="off" autocapitalize="none">`}`).join("")}</div>`).join("")}
    <button class="btn" id="pkC">Copy the list</button>`, (r) => {
    const count = () => { const left = rows.filter((x) => !done.has(x.it.id)).length; $("#pkN", r).innerHTML = left ? `<b class="num">${left}</b> to pack` : "All packed ✓"; $$(".pkbox", r).forEach((el, k) => el.classList.toggle("ok", B[k].got.every((g) => done.has(g.it.id)))); };
    $$("[data-p]", r).forEach((e) => (e.onchange = () => { e.checked ? done.add(e.dataset.p) : done.delete(e.dataset.p); try { localStorage.setItem(K, JSON.stringify([...done])); } catch { /* full: ticks last until this closes */ } count(); }));
    $$("[data-w]", r).forEach((e) => (e.onchange = async () => { const who = e.value.trim().replace(/^@/, ""); if (!who) return; e.disabled = true; try { await be.updateShowItem(id, e.dataset.w, { buyer: who }); const si = shows.find((x) => x.id === id)?.show_items.find((x) => x.item_id === e.dataset.w); if (si) si.buyer = who; const at = $("#sheet").scrollTop; packSheet(id); $("#sheet").scrollTop = at; } catch (x) { e.disabled = false; toast(plainErr(x.message)); } }));
    $("#pkC", r).onclick = async () => { const t = B.map((b) => `${b.who || "No name"} (${b.got.length})\n${b.got.map((g) => `  ${done.has(g.it.id) ? "[x]" : "[ ]"} ${name(g.it)}${g.it.location ? " (" + g.it.location + ")" : ""}`).join("\n")}`).join("\n\n"); try { await navigator.clipboard.writeText(t); toast("Packing list copied"); } catch { prompt("Copy this list", t); } };
    count();
  }, { onClose: () => { const s = shows.find((x) => x.id === openShowId); if (s) drawShow(s); } });
}
function addItemsSheet(sh) {
  const inShow = new Set((sh.show_items || []).map((x) => x.item_id)), busy = new Map();
  for (const i of items) { const h = heldIn(i.id); if (h) busy.set(i.id, h); }
  const all = items.filter((i) => ["in_hand", "listed"].includes(i.status) && !inShow.has(i.id) && !i.owner && W.planOf(i).plan !== "pc"), avail = [...all.filter((i) => !busy.has(i.id)), ...all.filter((i) => busy.has(i.id))];   // things promised to another show go last
  const sel = new Set();
  openSheet(`<h3>Add to ${esc(sh.name)}</h3><p style="color:var(--mute);margin:0">Tap them in the order you'll sell them.</p>
    ${avail.length > 8 ? `<div class="aifind"><input class="in" id="aiQ" type="search" placeholder="Search ${avail.length} items" aria-label="Search your items" autocomplete="off"><button class="btn sec sm" id="aiAll">Pick all</button></div>` : ""}
    <div class="list" id="pick">${avail.map((i) => rowHtml(i).replace('class="row"', 'class="row pickrow" aria-pressed="false"').replace("</button>", `<span class="check">${ic("check")}</span></button>`)).join("") || `<div class="empty">Nothing in hand to add.</div>`}<div class="empty" id="aiNo" hidden>Nothing matches.</div></div>
    <div class="cbfoot"><button class="btn" id="pkGo" disabled>Add selected</button></div>`, (r) => {
    const rows = $$(".pickrow", r), shown = () => rows.filter((x) => !x.hidden), any = () => shown().some((x) => !sel.has(x.dataset.id) && !busy.has(x.dataset.id)), some = () => shown().some((x) => sel.has(x.dataset.id));
    const paint = () => { const go = $("#pkGo", r); go.disabled = !sel.size; go.textContent = sel.size ? `Add ${sel.size} item${sel.size > 1 ? "s" : ""}` : "Add selected"; if ($("#aiAll", r)) { $("#aiAll", r).textContent = any() || !some() ? "Pick all" : "Clear"; $("#aiAll", r).disabled = !any() && !some(); } };
    const pick = (row, on) => { on ? sel.add(row.dataset.id) : sel.delete(row.dataset.id); row.classList.toggle("sel", on); row.setAttribute("aria-pressed", on); };
    rows.forEach((row) => (row.onclick = () => { const on = !sel.has(row.dataset.id); if (on && busy.has(row.dataset.id) && !confirm(`This one is already in ${busy.get(row.dataset.id)}. Add it here too?`)) return; pick(row, on); paint(); }));
    if ($("#aiQ", r)) $("#aiQ", r).oninput = (e) => { const q = e.target.value.trim().toLowerCase(), hit = invSearch(avail, q), on = new Set(avail.filter((i) => !q || hit(i)).map((i) => i.id)); rows.forEach((x) => { x.hidden = !on.has(x.dataset.id); }); $("#aiNo", r).hidden = on.size > 0; paint(); };
    if ($("#aiAll", r)) $("#aiAll", r).onclick = () => { const on = any(); shown().forEach((x) => { if (!on || !busy.has(x.dataset.id)) pick(x, on); }); paint(); };
    $$(".check svg", r).forEach((s) => { s.style.width = "14px"; s.style.height = "14px"; });
    $("#pkGo", r).onclick = async (e) => { e.target.disabled = true; try { const msg = await addToShowOk(sh, [...sel], (sh.show_items || []).length); closeSheet(); toast(msg); refresh(); } catch (x) { e.target.disabled = false; toast("Not added: " + plainErr(x.message), 6000); } };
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
const wheelSave = () => { if (wheel.picks) wheel.combos = keepers(wheel.picks); localStorage.setItem(WKEY, JSON.stringify(wheel)); };
function wheelPool() { return W.pool(items, shows, wheel.cfg); }
// Keep saved picks only while they still point at usable units; otherwise auto-pick fresh.
function wheelPicks(p) {
  if (wheel.picks) {
    wheel.picks = W.cleanPicks(wheel.picks, p.ok);
    return wheel.picks;
  }
  wheel.picks = W.autoPick(outPool(p.ok, wheel), wheel.cfg, W.cleanPicks(wheel.combos, p.ok)); wheelSave(); return wheel.picks;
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
  const cmp = sizes.map((s) => { const cs = W.scaled(c, s); const pk = s === c.spots ? picks : W.autoPick(outPool(p.ok, wheel), cs, keepers(picks)); return { s, a: W.analyze(pk, p.ok, cs, wheel.fees) }; });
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
  $("#wheelBox").innerHTML = `<button class="chip" id="wBack" style="margin-bottom:10px">‹ Vault</button>
    <h2 style="margin:0 0 10px">Wheel Builder</h2>
    <button class="askbar" id="wTalk">${ic("mic")}Talk to build it<small>100 spots, my PSA 9s…</small></button>
    <div class="chips" id="wSpots">${[100, 250, 500].map((s) => `<button class="chip ${c.spots === s ? "on" : ""}" data-s="${s}">${s} spots</button>`).join("")}
      <input class="in num" id="wSpotsC" inputmode="numeric" placeholder="custom" value="${[100, 250, 500].includes(c.spots) ? "" : c.spots}" style="width:86px;padding:7px 10px;font-size:14px"></div>
    <div class="wsimple">
      <div class="wline"><span>$ per spot</span><input class="in num" id="wPrice" inputmode="decimal" value="${c.price ?? ""}">
        <span>Chase</span><input class="in num" id="wHigh" inputmode="numeric" value="${c.high ?? ""}">
        <span>Mid</span><input class="in num" id="wMid" inputmode="numeric" value="${c.mid ?? ""}"></div>
      <div class="wline"><span>Ads and extra shipping $</span><input class="in num" id="wExtra" inputmode="decimal" placeholder="0" value="${c.extra || ""}" aria-label="Ads and extra shipping for the whole wheel"></div>
      <div class="wnote">Low spots fill the rest automatically: ${a.want.low}${a.want.binder ? ` · ${a.want.binder} binder` : ""}</div>
    </div>
    ${c.spots > 500 ? `<div class="note" style="text-align:left">Whatnot caps a Surprise Set at 500 items: run this as ${Math.ceil(c.spots / 500)} sets.</div>` : ""}

    <div class="wtwo"><div class="wL"><div class="wresult">
      <div class="wbig ${a.net >= 0 ? "up" : "down"}">${a.net >= 0 ? "Profit" : "Loss"} ${money(Math.abs(a.net))}</div>
      <div class="wflow">You spend <b class="cst">${money(a.totalCost)}</b> → take in <b>${money(a.gross - a.fees)}</b> after Whatnot fees</div>
      <div class="wnote">Buyers get <b>${money2(+a.evSpot.toFixed(2))}</b> of value per ${money2(c.price)} spot on average · you break even at <b>${money2(+a.breakeven.toFixed(2))}</b> a spot</div>
      ${shakyPicks.length ? `<div class="wnote" style="color:var(--warn)">${shakyPicks.length} pick${shakyPicks.length > 1 ? "s have" : " has"} a shaky price (${money(shakyVal)} of value, marked <em class="wshaky">thin</em>). Check real solds before you post the value.</div>` : ""}
      ${noCost.length ? `<div class="wnote" style="color:var(--warn)">${noCost.length} pick${noCost.length > 1 ? "s have" : " has"} no cost entered (counted as $0), so real profit is lower. Add costs, or swap them out if they're not free.</div>` : ""}
      ${a.gapCost ? `<div class="wnote" style="color:var(--gold)">Includes ${money(a.gapCost)} of stuff you still need to buy (below)</div>` : ""}
    </div>

    ${advice.length || p.boxesNoCount.length ? `<div class="sec-t">Still need</div><div class="wgap">
      ${advice.map((g) => `<div>${esc(g.text)}${g.alt ? ` <span>${esc(g.alt)}</span>` : ""} <b>~${money(g.cost)}</b></div>`).join("")}
      ${p.boxesNoCount.length ? `<div><button class="chip wsm" id="wPpb">${p.boxesNoCount.length} box${p.boxesNoCount.length > 1 ? "es need" : " needs"} a pack count →</button> <span>so their packs can go in the wheel</span></div>` : ""}
    </div>` : ""}</div><div>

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
    </details></div></div>

    <div class="wfoot">${p.missing.length ? `<button class="chip wsm" id="wMiss">${p.missing.length} skipped: no cost or market</button>` : ""}${p.held.length ? `<span>${p.held.length} already in other shows</span>` : ""}${p.kept.hold || p.kept.grade ? `<button class="chip wsm" id="wKept">${p.kept.hold || 0} hold · ${p.kept.grade || 0} grade, kept out</button>` : ""}${wheel.out?.length ? `<button class="chip wsm" id="wOut">${wheel.out.length} left out by you: allow again</button>` : ""}</div>
    <div class="grid2" style="margin-top:12px"><button class="btn sec small" id="wAuto">${ic("spark")}Re-pick</button><button class="btn small" id="wCommit" ${picks.length ? "" : "disabled"}>${ic("live")}Commit wheel</button></div>`;
  paintIcons($("#wheelBox"));

  const set = (k, v) => { c[k] = v; wheel.picks = null; wheelSave(); drawWheel(); };
  $("#wBack").onclick = closeWheel; $("#wTalk").onclick = () => openAsk({ wheel: true });
  $("#wOut")?.addEventListener("click", () => { wheel.out = []; wheel.picks = null; wheelSave(); drawWheel(); });
  $$("#wheelBox [data-s]").forEach((b) => (b.onclick = () => { const s = +b.dataset.s; Object.assign(c, W.scaled(c, s)); wheel.picks = null; wheelSave(); drawWheel(); }));
  $("#wSpotsC").onchange = (e) => { const s = Math.round(num(e.target.value)); if (s > 0) { Object.assign(c, W.scaled(c, s)); wheel.picks = null; wheelSave(); drawWheel(); } };
  const bind = (id, k, f = (v) => v) => ($("#" + id).onchange = (e) => { const v = num(e.target.value); set(k, v == null ? null : f(v)); });
  bind("wPrice", "price"); bind("wHigh", "high", Math.round); bind("wMid", "mid", Math.round);
  bind("wHighMin", "highMin"); bind("wLowMax", "lowMax"); bind("wSup", "supplies"); $("#wExtra").onchange = (e) => { c.extra = Math.max(0, num(e.target.value) || 0); wheelSave(); drawWheel(); }; bind("wMargin", "marginTarget", (v) => v / 100);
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
  const by = (x, y) => (x.tier === tier ? 0 : 1) - (y.tier === tier ? 0 : 1) || x.unitCost - y.unitCost, list = [...p.ok.filter((u) => !used.has(u.it.id)).sort(by), ...p.onHold.sort(by)], PL = { hold: "On hold", grade: "Set to grade", sell: "Set to sell single" };
  openSheet(`<h3>${replaceId ? "Swap for" : "Add to " + W.TIERS.find((t) => t[0] === tier)[1]}</h3>
    ${list.length > 8 ? `<input class="in" id="wpQ" type="search" placeholder="Search" aria-label="Search your items" autocomplete="off" style="margin:0 0 8px">` : ""}<div class="list">${list.map((u) => `<button class="row wpick" data-id="${u.it.id}"><div class="mid"><div class="a">${esc(u.it.title)}</div>
      <div class="b">${u.plan ? `<b class="wone">${PL[u.plan]}</b> ` : ""}${esc([u.it.sku, u.it.grader && u.it.grade ? `${u.it.grader} ${u.it.grade}` : null, W.TIERS.find((t) => t[0] === u.tier)[1], u.units > 1 ? u.units + " units" : null].filter(Boolean).join(" · "))}</div></div>
      <div class="end"><div class="m num cst">${money2(+u.unitCost.toFixed(2))}</div><div class="p num ${valC(u.unitMarket, u.unitCost)}">mkt ${money2(+u.unitMarket.toFixed(2))}</div></div></button>`).join("") || `<div class="empty">Nothing else in hand with a cost and market.</div>`}</div>`, (r) => {
    if ($("#wpQ", r)) $("#wpQ", r).oninput = (e) => { const q = e.target.value.trim().toLowerCase(), hit = invSearch(list.map((u) => u.it), q), on = new Set(list.filter((u) => !q || hit(u.it)).map((u) => u.it.id)); $$(".wpick", r).forEach((b) => (b.hidden = !on.has(b.dataset.id))); };
    $$(".wpick", r).forEach((b) => (b.onclick = async () => {
      const u = list.find((x) => x.it.id === b.dataset.id);
      if (u.plan) { if (!confirm(`${englishTitle(u.it)} is ${PL[u.plan].toLowerCase()}. Move it to the wheel pile and use it?`)) return; b.disabled = true;
        try { const attributes = { ...(u.it.attributes || {}), plan: "wheel" }; await be.updateItem(u.it.id, { attributes }); const i = items.find((x) => x.id === u.it.id); if (i) i.attributes = attributes; } catch (e) { b.disabled = false; return toast("Not moved: " + plainErr(e.message), 6000); } }
      const units = replaceId ? Math.min(u.units, wheel.picks.find((x) => x.id === replaceId).units) : Math.min(u.units, Math.max(1, wheel.cfg.spots));
      wheel.picks = wheel.picks.filter((x) => x.id !== replaceId);
      wheel.picks.push({ id: u.it.id, tier, units, pin: true }); if (wheel.out) wheel.out = wheel.out.filter((x) => x !== u.it.id);
      wheelSave(); closeSheet(); drawWheel();
    }));
  });
}

function wheelCommitSheet(a) {
  const c = wheel.cfg, over = a.have.high + a.have.mid + a.have.low + (a.have.binder || 0) - c.spots;
  if (over > 0) return toast(`${c.spots + over} prizes for ${c.spots} spots. Take ${over} out or add spots`, 6000);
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
        const rows = new Map(); for (const x of ps) for (const y of W.partsOf(x)) { const r = rows.get(y.id); if (r) r.units += y.n * x.units; else rows.set(y.id, { id: y.id, units: y.n * x.units, tier: x.tier }); }   // one row per item, even when it's in two spots
        const all = [...rows.values()];
        try { await be.addToShow(storeId, sh.id, all.map((x) => x.id), 0);
          for (const x of all) await be.updateShowItem(sh.id, x.id, { units: x.units, tier: x.tier }); }
        catch (e) { await be.deleteShow(sh.id).catch(() => {}); throw e; }   // no empty show left behind
        wheel.picks = null; wheel.combos = []; wheel.out = []; wheel.cfg = { ...wheel.cfg, extra: 0 }; wheelUndo.length = 0; wheelSave();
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
    <div class="grid2"><button class="btn sec small" id="plCopy">${ic("doc")}Copy</button><button class="btn sec small" id="plPrint">${ic("doc")}Print</button></div>${sh.wheel || sh.format === "wheel" ? `<button class="btn ghost" id="plNum">Number sheets and stickers</button>` : ""}`, (r) => {
    if ($("#plNum", r)) $("#plNum", r).onclick = () => numberSheet(sh);
    $("#plCopy", r).onclick = () => { navigator.clipboard?.writeText(text); toast("Pick list copied"); };
    $("#plPrint", r).onclick = () => { const w = window.open("", "_blank"); if (!w) return toast("Allow pop-ups to print"); w.document.write(`<title>${esc(sh.name)}</title><pre style="font:14px/1.5 -apple-system,system-ui;white-space:pre-wrap">${esc(text)}</pre>`); w.document.close(); w.print(); };
  });
}

// Winner picks a number: print sheets to cross off on camera, or stickers for the packs and raw cards.
// The stacks a winner picks a number from: every item with more than one in the wheel, and the raw cards that fill the rest.
function wheelStacks(sh) {
  const sets = [], seen = new Set();
  for (const si of sh.show_items || []) { const it = items.find((i) => i.id === si.item_id), st = it && setIn(sh, it); if (st && !seen.has(it.id)) { const ids = st.xs.map((x) => x.it.id); ids.forEach((x) => seen.add(x)); sets.push({ ids, units: st.units || 1 }); } }
  return stacksFor({ spots: sh.wheel?.cfg?.spots | 0, binders: sh.wheel?.cfg?.binders | 0, sets, rows: (sh.show_items || []).map((si) => { const it = items.find((i) => i.id === si.item_id); return it && { id: it.id, name: W.unitTitle(it, englishTitle(it)), units: siUnits(si, it).units }; }).filter(Boolean) });
}
function numberSheet(sh) {
  let list = wheelStacks(sh);
  if (!list.length) list = [{ name: "Raw cards", n: 100 }];
  openSheet(`<h3>Number sheets</h3><p class="note" style="text-align:left;margin:0 0 8px">For stacks where the winner picks a number.</p><div id="nmL"></div>
    <button class="linkish" id="nmA">+ Add a stack</button><div class="cpnote" id="nmC" role="status"></div>
    <button class="btn" id="nmS">Print cross-off sheets</button><div class="grid2"><button class="btn sec small" id="nmT">Small stickers</button><button class="btn sec small" id="nmB">Big stickers</button></div>
    <p class="note" style="text-align:left">Stickers fit letter-size label sheets: small = 80 a page (Avery 5167 size), big = 30 a page (Avery 5160 size). Print at 100% and try one on plain paper first.</p>`, (r) => {
    const count = () => { const k = cleanStacks(list), n = k.reduce((a, x) => a + x.n, 0), pg = (z) => `${pagesFor(k, z)} page${pagesFor(k, z) === 1 ? "" : "s"}`; $("#nmC", r).textContent = n ? `${fmtN(n)} numbers. Stickers: ${pg("small")} small or ${pg("large")} big.` : "Add a stack first."; ["#nmS", "#nmT", "#nmB"].forEach((b) => ($(b, r).disabled = !n)); };
    const draw = () => { $("#nmL", r).innerHTML = list.map((x, k) => `<div class="nmrow"><input class="in" data-nn="${k}" value="${esc(x.name)}" aria-label="Stack name" maxlength="60"><input class="in num" data-nc="${k}" value="${x.n}" inputmode="numeric" aria-label="How many"><button class="wx" data-nx="${k}" aria-label="Remove this stack">✕</button></div>`).join("");
      $$("[data-nn]", r).forEach((e) => (e.oninput = () => { list[e.dataset.nn].name = e.value; })); $$("[data-nc]", r).forEach((e) => (e.oninput = () => { list[e.dataset.nc].n = e.value; count(); })); $$("[data-nx]", r).forEach((e) => (e.onclick = () => { list.splice(+e.dataset.nx, 1); draw(); })); count(); };
    const out = (html) => { const w = window.open("", "_blank"); if (!w) return toast("Allow pop-ups to print"); w.document.write(html); w.document.close(); w.print(); };
    $("#nmA", r).onclick = () => { list.push({ name: "Packs", n: 50 }); draw(); };
    $("#nmS", r).onclick = () => out(sheetHtml(sh.name, list)); $("#nmT", r).onclick = () => out(labelHtml(sh.name, list, "small")); $("#nmB", r).onclick = () => out(labelHtml(sh.name, list, "large"));
    draw();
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
    const keep = async (patch) => { const v = { ...cfg, ...patch }; if (be.saveSetting) await be.saveSetting(st.id, "whatnot_csv", v); else await be.updateStore(st.id, { settings: { ...(st.settings || {}), whatnot_csv: v } }); stores = await be.stores(); };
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
          title: (u.broken ? W.packName(listingTitle(it)) : listingTitle(it)).slice(0, 80),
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
  const st = (v) => v === "ok" ? `<b style="color:var(--yes)">working ✓</b>` : v === "missing" || !v ? `<b style="color:var(--mute)">not set</b>` : `<b style="color:var(--no)">${esc(v)}</b>`;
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
const LOOKS = [["gallery", "Gallery"], ["dark", "Gallery dark"], ["bold", "Bold"]], look = () => document.documentElement.dataset.theme;
const putLook = () => window.vdLook();   // set in index.html so the first paint is already right
// Settings shows at once with what we knew last time; the numbers from the server fill in after. A slow or odd answer never hides Sign out.
const moreKnown = {};
async function drawMore() {
  const id = storeId, st = stores.find((s) => s.id === id) || {}, had = moreKnown[id], list = (p) => p.then((x) => (Array.isArray(x) ? x : []), () => []);
  if (had || !be.local) paintMore(had || { use: { text: "…" }, sys: null, review: [], custom: [] });
  const [use, sys, review, custom] = await Promise.all([aiUse(st).catch(() => had?.use || { text: "" }), be.local ? be.status().catch(() => null) : null, be.priceReview ? list(be.priceReview(id)) : [], be.customOrders ? list(be.customOrders()) : []]);
  const got = moreKnown[id] = { use, sys, review, custom }; if (id === storeId && (!had && !be.local || JSON.stringify(got) !== JSON.stringify(had))) paintMore(got);
}
function paintMore({ use, sys, review, custom }) {
  const st = stores.find((s) => s.id === storeId) || {};
  const ships = st.ship_names || [];
  const li = (icn, color, label, right, id = "") => `<button class="li" ${id ? `id="${id}"` : ""}><span class="ic" style="background:color-mix(in srgb,${color} 13%,transparent);color:${color}">${ic(icn)}</span>${label}<span class="r">${right}</span></button>`;
  const newCustom = custom.filter((o) => o.status === "new").length;
  const openF = new Set($$("#moreBox details[open]").map((x) => x.id)), fold = (id, name, hint, body) => `<details class="more setf" id="${id}"${openF.has(id) ? " open" : ""}><summary>${name} <span>${hint}</span></summary>${body}</details>`, pcOpen = openF.has("pcFold");
  $("#moreBox").innerHTML = `
    <div class="group">
      ${li("bolt", "var(--warn)", "Plan", esc((st.plan || "trial").replace(/_/g, " ")) + " ›", "mPlan")}
      <div class="li usage"><span class="ic" style="background:color-mix(in srgb,var(--yes) 13%,transparent);color:var(--yes)">${ic("chart")}</span>AI this month<span class="r">${use.text}</span>${useBar(use)}</div>
      ${be.local ? "" : `<button class="li" id="mDbl" role="switch" aria-checked="${st.settings?.double_check === true}"><span class="ic" style="background:color-mix(in srgb,var(--violet) 13%,transparent);color:var(--violet)">${ic("spark")}</span><span class="lsub">Double-check tricky photos<small>A stronger AI looks again. Uses 2x scans when it does.</small></span><i class="tog"></i></button>`}
      ${review?.length ? li("tag", "var(--warn)", "Prices to check", review.length + " ›", "mReview") : ""}
      ${be.customOrders && be.updateCustomOrder && !isCollector() ? li("tag", "var(--violet)", "Custom orders", (newCustom ? newCustom + " new" : "") + " ›", "mCustom") : ""}
    </div>
    ${fold("stFold", isCollector() ? "Collection" : "Store", isCollector() ? "name, your list" : "name, SKUs, team, your list", `<div class="group">
      ${li("store", "var(--warn)", esc(st.name || ""), "Rename ›", "mName")}
      ${isCollector() ? "" : li("tag", "var(--violet)", "SKU prefix", esc(st.sku_prefix || "VI") + " ›", "mSku")}
      ${isCollector() ? "" : li("truck", "var(--blue)", "Names on packages", (ships.length || "Add") + " ›", "mShips")}
      ${be.tracker ? li("mail", "var(--violet)", "Order emails", "›", "mWn") : ""}
      ${be.team && !isCollector() && can("team") ? li("store", "var(--blue)", "Team", "›", "mTeam") : ""}
      ${be.addItems ? li("plus", "var(--warn)", "Type in an item", "no photo ›", "mType") + li("doc", "var(--yes)", "Bring in a list", "›", "mList") + li("doc", "var(--blue)", "Save my list", "spreadsheet", "mSave") : ""}
      ${be.local ? li("shield", "var(--yes)", "My online account", "›", "mAcct") : ""}
    </div>`)}
    ${fold("lkFold", "Look", "how the app looks", `<div class="themes">${LOOKS.map(([k, l]) => `<button data-theme="${k}" class="${look() === k ? "on" : ""}" aria-pressed="${look() === k}"><i class="lk-${k}"></i>${l}</button>`).join("")}</div>`)}
    ${fold("acFold", "Account", "privacy, sign out", `<div class="group">
      ${li("shield", "var(--yes)", "AI photo reading", "›", "mAi")}
      ${li("doc", "var(--mute)", "Privacy policy", "›", "mPriv")}
      ${li("doc", "var(--mute)", "Terms of use", "›", "mTerms")}
      ${li("mail", "var(--mute)", "Help & support", "›", "mHelp")}
      ${li("out", "var(--mute)", "Sign out", "", "mOut")}
      ${li("trash", "var(--no)", "Delete account", "", "mDel")}
    </div>`)}
    ${sys ? `<details class="more setf" id="pcFold"${pcOpen ? " open" : ""}><summary>This PC <span>keys, price lists, sync</span></summary><div class="group">
      ${li("shield", sys.key ? "var(--yes)" : "var(--no)", "Claude key", sys.key ? "On" : "Not set")}
      ${li("tag", sys.prices?.pricecharting === "ok" || sys.prices?.ebay === "ok" ? "var(--yes)" : "var(--no)", "Price & cert keys", priceTxt(sys.prices) + " ›", "mKeys")}
      ${sys.priceList && (sys.priceList.products || Object.keys(sys.priceList.failed || {}).length) ? li("tag", "var(--yes)", "Price list", (() => { const pl = sys.priceList, bad = Object.keys(pl.failed || {});
        return `${pl.products ? esc(niceDay(pl.day)) : "loading…"}${bad.length ? ` · <span style="color:var(--warn)">${bad.map((n) => esc(n.replace(/-/g, " ").replace(/s$/, ""))).join(", ")} failing</span>` : ""}`; })()) : ""}
      ${li("chart", "var(--blue)", "Sync old app", sys.sync?.last ? `${new Date(sys.sync.last).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} ›` : "›", "mSync")}
    </div></details>` : ""}
    ${be.demo ? `<button class="btn sec small" id="mReset" style="margin-top:18px">Reset demo data</button>` : ""}`;
  $("#mKeys") && ($("#mKeys").onclick = () => keysSheet(sys.prices || {}));
  $("#mReview") && ($("#mReview").onclick = async () => reviewSheet(await be.priceReview(storeId)));
  // Link straight to the key screen: http://localhost:5333/#keys
  $("#mType") && ($("#mType").onclick = () => typeIn());
  $("#mTeam") && ($("#mTeam").onclick = teamSheet);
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
  $("#mList") && ($("#mList").onclick = bringList);
  $("#mSave") && ($("#mSave").onclick = saveList);
  $("#mShips") && ($("#mShips").onclick = shipSheet);
  $$("#moreBox [data-theme]").forEach((b) => (b.onclick = () => { localStorage.setItem("vi_look", b.dataset.theme); putLook(); $$("#moreBox [data-theme]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); }));
  $("#mWn") && ($("#mWn").onclick = () => mailSheet());
  $("#mDbl") && ($("#mDbl").onclick = async (e) => {
    const b = e.currentTarget, on = b.getAttribute("aria-checked") !== "true"; b.disabled = true; b.setAttribute("aria-checked", on);
    try { if (be.saveSetting) await be.saveSetting(st.id, "double_check", on); else { const cur = (await be.stores()).find((s) => s.id === st.id); await be.updateStore(st.id, { settings: { ...(cur?.settings || {}), double_check: on } }); } stores = await be.stores(); toast(on ? "Double-check on" : "Double-check off"); }
    catch { b.setAttribute("aria-checked", !on); toast("Couldn't save. Check your connection, or ask the store owner."); }
    b.disabled = false;
  });
  $("#mPlan").onclick = () => openSheet(`<h3>Plans</h3>
    <div class="note" id="planNow" style="text-align:left;margin-top:0"></div>
    ${!cfg.IAP ? "" : (isCollector() ? [["Free", "$0", "unlimited slab checks · collection tracking · AI scans on paid plans"], ["Collector", "$9.99/mo", "150 scans · unlimited slab checks · stolen-list check"], ["Collector Plus", "$19.99/mo", "300 scans · price tracking"], ["Collector Max", "$39.99/mo", "650 scans · everything for collectors"]] : [["Seller", "$29.99/mo", "500 scans · intake · inventory + profit · SKUs · order emails"], ["Streamer", "$49.99/mo", "800 scans · Hey Vault desktop scanner · OBS live overlay · shows · Wheel Builder"], ["Shop", "$149.99/mo", "2,500 scans · Hey Vault Pro (several cams) · 5 team logins · deep reads first · consignment · multi-location"], ["Enterprise", "from $299/mo", "Big breakers and card shops · custom limits · API"]]).map(([n, p, d]) => `<div class="showcard"><div class="h"><b>${n}</b><b style="color:var(--gold)">${p}</b></div><div style="color:var(--mute);font-size:13px;margin-top:6px">${d}</div></div>`).join("")}
    <p class="note">${cfg.IAP ? "Plans are bought with Apple in-app purchase and renew monthly. Cancel any time in iPhone Settings." : "The app is free right now, with 25 scans a month. Checking a slab by its barcode doesn't use one. If we add paid plans, we'll tell you before anything costs money."}</p>`, async (r) => {
    const n = $("#planNow", r); if (!n) return;
    const u = await aiUse(st);
    n.innerHTML = `Your plan: <b>${esc((st.plan || "trial").replace(/_/g, " "))}</b> · AI this month: <b class="num">${u.text}</b>${useBar(u)}<small style="color:var(--mute)">One scan covers up to 3 photos. Double-checked photos use 2x.</small>`;
  });
  $("#mAi").onclick = async () => {
    const ok = await be.hasConsent();
    openSheet(`<h3>AI photo reading</h3><p style="color:var(--mute)">Vault Reader is powered by Anthropic's Claude, a third-party AI service. Photos you snap are sent to it through our servers to identify items and read labels.</p>
      <p style="margin:6px 0 12px"><b style="color:${ok ? "var(--yes)" : "var(--gold)"}">${ok ? "On: you've agreed. Tap Read on any snap." : "Not agreed yet."}</b></p>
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
boot().catch((e) => { document.body.innerHTML = `<div class="gate"><h1>Couldn't open Vault Decks</h1><p>Check your internet, then try again. Photos waiting to send are safe on this phone.</p><button class="btn" id="bootGo">Try again</button><p class="note">${esc(e.message)}</p></div>`; $("#bootGo").onclick = () => location.reload(); addEventListener("online", () => location.reload()); });

// Pick up new versions by itself: when the app comes back into view (or every 2 min) and the shell version changed, reload
// unless a sheet is open or something is being typed.
{
  const ver = async () => { try { return (await (await fetch("sw.js", { cache: "no-store" })).text()).match(/vi-shell-v\d+/)?.[0]; } catch { return null; } };
  let mine = null; ver().then((v) => (mine = v));
  const check = async () => {
    if (document.hidden || !mine) return;
    const v = await ver(); if (!v || v === mine) return;
    const busy = waiting.length || reading.size || document.querySelector("#sheet.on, #scanRoot .scan") || ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
    if (busy) return; location.reload();
  };
  document.addEventListener("visibilitychange", check); addEventListener("focus", check); setInterval(check, 120000);
}
