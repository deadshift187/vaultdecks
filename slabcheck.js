import { openCam, wireSwitch } from "./cams.js";
import { certHunt } from "./certhunt.js";
import { readBars, quarter } from "./barread.js";
import { certPage, showPage, closePage, roomy, PAGE_W, hasSheet, showSheet } from "./certpage.js";
// Slab check: point the camera at a graded slab's barcode or QR code. The cert number comes straight from the
// code (exact, free, no AI), then the server looks up what it knows about that cert: our inventory, past scans,
// the stolen list, and PSA's official records when a PSA token is set. Optional: send each result to the
// stream overlay (overlay.html in OBS).
// iPhone Safari has no BarcodeDetector, so it falls back to ZXing (open source, vendor/zxing.min.js, runs on the phone).

let zxingLoaded = null;
function loadZxing() {
  if (window.ZXing) return Promise.resolve();
  return (zxingLoaded ||= new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/zxing.min.js"; s.onload = res; s.onerror = () => rej(new Error("barcode reader didn't load")); document.head.appendChild(s); }));
}

// Grading-company slab codes -> { cert, grader }. Product UPC/EAN codes on the card or package are not certs.
export function parseSlabCode(raw, format = "") {
  const s = String(raw || "").trim();
  const url = s.match(/psacard\.com\/cert\/(\d{6,10})/i) || s.match(/psacard\.com.*?[?&]cert(?:no|number)?=(\d{6,10})/i);
  if (url) return { cert: url[1], grader: "PSA", sure: true };
  const cgc = s.match(/cgc(?:cards|comics)?\.com\/certlookup\/(\d{7,10}(?:-\d{3})?)/i);
  if (cgc) return { cert: cgc[1], grader: "CGC", sure: true };
  const bgs = s.match(/beckett\.com\/.*?(\d{7,10})/i);
  if (bgs) return { cert: bgs[1], grader: "BGS", sure: true };
  if (/ean|upc/i.test(format)) return null;
  const comic = s.match(/^(\d{7,10}-\d{3})$/);   // CGC comics/magazines: 4210012345-001
  if (comic) return { cert: comic[1], grader: "CGC", sure: true };
  const d = s.replace(/[\s-]/g, "");
  if (!/^\d{7,12}$/.test(d)) return null;
  // Best guess by length; the person can switch the grader in the result card.
  if (format === "itf") return d.length === 8 ? { cert: d, grader: "PSA", sure: true } : null;   // only older PSA labels use this barcode
  if (d.length <= 9) return { cert: d, grader: "PSA", sure: false };
  if (d.length === 10 && d.startsWith("00")) return { cert: d, grader: "BGS", sure: false };
  if (d.length === 10) return { cert: d, grader: "CGC", sure: false };
  return { cert: d, grader: "", sure: false };
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const money = (n) => (n == null || isNaN(n) ? "" : "$" + Number(n).toLocaleString(undefined, { maximumFractionDigits: n < 100 ? 2 : 0 }));

export async function openSlabCheck({ lookup, push, read }) {
  const root = document.getElementById("scanRoot");
  const stream0 = localStorage.getItem("vault.slab.stream") === "1";
  root.innerHTML = `<div class="scan slabcheck">
    <video playsinline autoplay muted></video>
    <div class="frame slim"></div>
    <div class="bar"><button data-a="close">Close</button>
      <label class="streamtog${push ? "" : " hide"}"><input type="checkbox" ${stream0 ? "checked" : ""}> Show on stream</label>
      <label class="streamtog pagetog${roomy() || hasSheet() ? "" : " hide"}"><input type="checkbox"> Open its page</label>
      <button data-a="cam" class="hide">Switch camera</button><button data-a="torch" class="hide">Light</button></div>
    <div class="hintx">Point at the barcode on the label. Newer PSA: show the QR on the back</div>
    <div class="result"></div>
    <div class="manual"><input inputmode="numeric" placeholder="or type the cert #"><button>Check</button></div>
  </div>`;
  const el = root.firstElementChild, video = el.querySelector("video"), out = el.querySelector(".result");
  const tog = el.querySelector(".streamtog:not(.pagetog) input");
  tog.onchange = () => localStorage.setItem("vault.slab.stream", tog.checked ? "1" : "0");
  let stream, closed = false, timer, last = "", lastAt = 0;
  // The grading company's page in a small window beside the result. Remembered on this computer.
  const ptog = el.querySelector(".pagetog input"); ptog.checked = hasSheet() ? localStorage.getItem("vault.slab.page") !== "0" : roomy() && localStorage.getItem("vault.slab.page") === "1";
  const lay = () => { el.classList.toggle("paged", ptog.checked && !hasSheet()); el.style.setProperty("--pw", PAGE_W + "px"); }; lay();
  let pageUrl = "", opened = "";
  const openPage = () => {
    if (hasSheet()) {   // iPhone app: the camera and result move to the top half while the page is up
      el.classList.add("half");
      showSheet(pageUrl).then((gone) => { if (gone) el.classList.remove("half"); }, (e) => { el.classList.remove("half"); el.querySelector(".hintx").textContent = e.message; });
      return true;
    }
    const ok = showPage(pageUrl); if (!ok) el.querySelector(".hintx").textContent = "Your browser blocked the small window. Allow pop-ups for this site, or tap the page button"; return ok; };
  ptog.onchange = () => { localStorage.setItem("vault.slab.page", ptog.checked ? "1" : "0"); lay(); if (ptog.checked && pageUrl) openPage(); if (!ptog.checked) closePage(); };
  const close = () => { closed = true; closePage(); clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); root.innerHTML = ""; };
  el.querySelector('[data-a="close"]').onclick = close;

  // says so when the card went nowhere, so nobody finds out mid-show that the overlay is closed
  const send = async (r) => { const h = el.querySelector(".hintx"); try { const x = await push(r); h.textContent = x?.shown === false ? "No overlay is open on your stream. Set it up in Shows → Stream overlay" : "On stream ✓"; navigator.vibrate?.(20); } catch (e) { h.textContent = e.message; } };
  async function show(code) {
    const k = code.grader + code.cert;
    if (k === last && Date.now() - lastAt < 8000) return;   // same slab still in view
    last = k; lastAt = Date.now();
    navigator.vibrate?.(40);
    pageUrl = certPage(code.cert, code.grader, code.raw);
    if (ptog.checked && pageUrl && pageUrl !== opened) { opened = pageUrl; openPage(); }   // once per slab, not again while it's held up
    out.innerHTML = `<div class="sc-card"><div class="sc-top"><b>${esc(code.grader || "Cert")} ${esc(code.cert)}</b><span class="dot reading"></span></div><div class="sc-sub">Looking it up…</div></div>`;
    let r;
    try { r = await lookup(code.cert, code.grader); if (!r.title && known[code.cert]) r = { ...known[code.cert], stolen: r.stolen, source: "Read from the label (not verified)" }; } catch (e) { out.innerHTML = `<div class="sc-card"><b>${esc(code.cert)}</b><div class="sc-sub">${esc(e.message)}</div></div>`; return; }
    draw(r, code);
    if (push && tog.checked && r.title && !r.stolen) send(r);
  }
  // No public record (CGC, BGS and SGC don't share theirs): read the label itself from the camera picture. Uses one scan, only when tapped.
  const known = (() => { try { return JSON.parse(localStorage.getItem("vi_certreads")) || {}; } catch { return {}; } })();
  async function readLabel(r, code) {
    const b = out.querySelector(".readit"); b.disabled = true; b.textContent = "Reading…";
    try {
      const c = document.createElement("canvas"); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext("2d").drawImage(video, 0, 0);
      const got = await read(await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92)), code);
      if (!got?.title) throw new Error("Couldn't read it. Hold it steady and fill the frame.");
      if (got.cert && String(got.cert).replace(/\D/g, "") !== code.cert.replace(/\D/g, "")) throw new Error("A different slab was in the picture. Hold this one up and try again.");
      const card = { ...got, cert: code.cert, stolen: r.stolen ?? got.stolen ?? null, source: "Read from the label (not verified)" };
      const { stolen, ...keep } = card; known[code.cert] = keep; localStorage.setItem("vi_certreads", JSON.stringify(Object.fromEntries(Object.entries(known).slice(-300))));
      last = code.grader + code.cert; lastAt = Date.now(); draw(card, { ...code, grader: card.grader || code.grader, sure: true });
      if (push && tog.checked && !card.stolen) send(card);
    } catch (e) { b.disabled = false; b.textContent = "Read the label"; el.querySelector(".hintx").textContent = e.message; }
  }
  function draw(r, code) {
    pageUrl = certPage(r.cert || code.cert, r.grader || code.grader, code.raw);
    const graders = ["PSA", "CGC", "BGS", "TAG", "SGC"];
    out.innerHTML = `<div class="sc-card ${r.stolen ? "bad" : r.title ? "ok" : ""}">
      <div class="sc-top"><b>${esc(r.title || "Not in our records yet")}</b><span class="dot ${r.stolen ? "red" : r.title ? "green" : "amber"}"></span></div>
      <div class="sc-sub">${esc([r.set, r.number && "#" + r.number, r.variant].filter(Boolean).join(" · "))}</div>
      <div class="sc-row"><span class="g">${esc(r.grader || code.grader)} ${esc(r.grade || "")}</span><span>cert ${esc(r.cert)}</span>${r.price != null ? `<span class="p">${money(r.price)}</span>` : ""}</div>
      ${r.pop ? `<div class="sc-sub">Pop ${r.pop.total ?? "?"}${r.pop.higher != null ? ` · ${r.pop.higher} higher` : ""}</div>` : ""}
      ${r.stolen ? `<div class="sc-warn">This cert number was found on the ${esc(String(r.stolen).replace(/\s*\(.*\)\s*/, ""))}. Always double-check the cert number and the list yourself first. It could be a mix-up.</div>` : ""}
      <div class="sc-sub src">${esc(r.source || "")}${!code.sure && !r.sku ? ` · grader guessed from the number:` : ""}</div>
      ${!code.sure && !r.sku ? `<div class="sc-g">${graders.map((g) => `<button class="chip ${g === code.grader ? "on" : ""}" data-g="${g}">${g}</button>`).join("")}</div>` : ""}
      <div class="sc-g">${pageUrl ? `<a class="chip pg" href="${esc(pageUrl)}" target="_blank" rel="noopener">${esc(r.grader || code.grader || "Grader")}'s page ↗</a>` : ""}${certHunt(r.cert || code.cert, r.grader || code.grader).map(([l, u]) => `<a class="chip" href="${esc(u)}" target="_blank" rel="noopener">${esc(l)} ↗</a>`).join("")}</div>
      ${r.price != null ? `<div class="sc-sub">${r.price_from ? `Priced as: ${esc(r.price_from)}. ` : ""}Estimated price, always double-check.</div>` : ""}
      ${read && !r.title && stream ? `<button class="chip readit">Read the label</button>` : ""}
      ${push && r.title && !r.stolen ? `<button class="chip push">Show on stream now</button>` : ""}
    </div>`;
    out.querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => { last = ""; show({ ...code, grader: b.dataset.g, sure: true }); }));
    const pg = out.querySelector(".pg"); if (pg) pg.onclick = (e) => { if (roomy() || hasSheet()) { e.preventDefault(); openPage(); } };
    out.querySelector(".readit")?.addEventListener("click", () => readLabel(r, code));
    out.querySelector(".push")?.addEventListener("click", () => send(r));
  }
  el.querySelector(".manual button").onclick = () => { const v = el.querySelector(".manual input").value.replace(/[^\d-]/g, ""); const c = parseSlabCode(v); if (c) { last = ""; show(c); } };

  const SIZE = [1920, 1080];
  const use = async (s) => {
    stream = s; video.srcObject = stream;
    const track = stream.getVideoTracks()[0];
    try { await track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch {}
    const b = el.querySelector('[data-a="torch"]');
    if (track.getCapabilities?.()?.torch) { b.classList.remove("hide"); let on = false; b.onclick = () => { on = !on; track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); }; }
    else b.classList.add("hide");
  };
  // No camera yet: say why, and start by itself as soon as one is plugged in or switched on. Typing the cert still works.
  while (!stream && !closed) {
    try { stream = await openCam("vi_slabcam", SIZE); }
    catch (e) {
      const none = e.name === "NotFoundError" || e.name === "OverconstrainedError";
      el.querySelector(".hintx").textContent = none ? "No camera found. Plug it in or turn it on and it starts by itself. Or type the cert #." : (e.message || "Camera not available here.") + (e.name === "NotReadableError" ? " This starts by itself after that." : " Type the cert # below.");
      if (e.name === "NotAllowedError" || !navigator.mediaDevices) return;
      await new Promise((ok) => { const go = () => { clearTimeout(t); navigator.mediaDevices.removeEventListener?.("devicechange", go); ok(); }, t = setTimeout(go, 5000); navigator.mediaDevices.addEventListener?.("devicechange", go); });
    }
  }
  if (closed) return stream?.getTracks().forEach((t) => t.stop());
  el.querySelector(".hintx").textContent = "Point at the barcode on the label. Newer PSA: show the QR on the back";
  await use(stream);
  wireSwitch(el.querySelector('[data-a="cam"]'), "vi_slabcam", SIZE, () => stream, async (s) => { if (closed) return s.getTracks().forEach((t) => t.stop()); await use(s); }, (t) => (el.querySelector(".hintx").textContent = t));

  // decoder: native BarcodeDetector where it exists, else ZXing on a center crop of the frame
  let detect;
  if ("BarcodeDetector" in window) {
    const det = new window.BarcodeDetector({ formats: ["code_128", "qr_code", "code_39", "data_matrix"] });
    detect = async () => { const c = (await det.detect(video))[0]; return c && { text: c.rawValue, format: c.format }; };
  } else {
    await loadZxing();
    const Z = window.ZXing, hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.QR_CODE, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.DATA_MATRIX]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    const reader = new Z.MultiFormatReader(); reader.setHints(hints);
    const cv = document.createElement("canvas"), cx = cv.getContext("2d", { willReadFrequently: true });
    detect = async () => {
      const w = video.videoWidth, h = video.videoHeight; if (!w) return null;
      const cw = Math.round(w * 0.84), ch = Math.round(h * 0.5), k = Math.min(1, 1280 / cw);
      cv.width = Math.round(cw * k); cv.height = Math.round(ch * k);
      cx.drawImage(video, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, cv.width, cv.height);
      try {
        const bmp = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)));
        const r = reader.decodeWithState(bmp); return { text: r.getText(), format: String(Z.BarcodeFormat[r.getBarcodeFormat()] || "") };
      } catch { return null; }   // NotFoundException on most frames
    };
  }
  // Label barcodes go through our own reader (barread.js) on the whole picture; the general one above handles QR codes.
  const bc = document.createElement("canvas"), bx = bc.getContext("2d", { willReadFrequently: true }); let turn = 0;
  const bars = () => {
    const k = Math.min(1, 1920 / Math.max(video.videoWidth, video.videoHeight)), w = (bc.width = Math.round(video.videoWidth * k)), h = (bc.height = Math.round(video.videoHeight * k));
    bx.drawImage(video, 0, 0, w, h); const d = bx.getImageData(0, 0, w, h).data, g = new Uint8ClampedArray(w * h);
    for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    const want = (t, f) => !!parseSlabCode(t, f), way = turn++ % 3;   // level first, then tilted, then sideways
    return way === 0 ? readBars(g, w, h, want, [0, 0.09, -0.09]) : way === 1 ? readBars(g, w, h, want, [0, 0.2, -0.2]) : readBars(quarter(g, w, h), h, w, want, [0, 0.09, -0.09]);
  };
  let busy = false;
  timer = setInterval(async () => {
    if (busy || closed || video.readyState < 2) return; busy = true;
    try { const c = bars() || await detect(); const code = c && parseSlabCode(c.text, c.format); if (code) show({ ...code, raw: c.text }); } catch {} finally { busy = false; }
  }, 200);
}
