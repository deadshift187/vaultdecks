// Centering check: line up the card's 4 corners, the photo is flattened, then line up the printed border. Free: no AI, nothing uploaded.
// Limits used (front / back): 10 = 55/45 and 75/25 (PSA and CGC), 9 = 60/40 and 90/10 (PSA). Centering is one part of a grade, never the grade.
export const LIMITS = [["10", 55, 75], ["9", 60, 90]];

// Unit square -> the 4 corners (top left, top right, bottom right, bottom left), with perspective.
export function warp(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, den = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(den) < 1e-9) return null;
  const g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den, a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  return (u, v) => { const w = g * u + h * v + 1; return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w]; };
}
// Corners in order, not crossed or folded in.
export function goodQuad(q) {
  const s = q.map((p, i) => { const a = q[(i + 1) % 4], b = q[(i + 2) % 4]; return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]); });
  return s.every((x) => x > 1e-6);
}
// l, r, t, b = border widths. The bigger side comes first: 55 means 55/45.
export function centering({ l, r, t, b }) {
  const part = (x, y) => { const s = x + y; return s > 0 ? Math.round((Math.max(x, y) / s) * 1000) / 10 : 50; };
  return { lr: part(l, r), tb: part(t, b), wide: l > r ? "left" : l < r ? "right" : "", tall: t > b ? "top" : t < b ? "bottom" : "" };
}
export const topGrade = (c, back = false) => { const w = Math.round(Math.max(c.lr, c.tb)); return LIMITS.find((x) => w <= x[back ? 2 : 1])?.[0] || null; };
export const say = (n) => { const a = Math.round(n); return `${a}/${100 - a}`; };

const W = 630, H = 880, PAD = 0.09;
function flatten(img, q, cv) {
  const f = warp(q), g = cv.getContext("2d"), N = 14; cv.width = W; cv.height = H;
  const tri = (s, d) => {   // one triangle of the photo onto the flat card
    const [[x0, y0], [x1, y1], [x2, y2]] = s, [[u0, v0], [u1, v1], [u2, v2]] = d, k = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (!k) return;
    const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / k, c = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / k, b = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / k, e = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / k;
    const mx = (u0 + u1 + u2) / 3, my = (v0 + v1 + v2) / 3, o = ([x, y]) => { const n = Math.hypot(x - mx, y - my) || 1; return [x + (x - mx) / n, y + (y - my) / n]; };   // 1px bigger, so no seams
    g.save(); g.beginPath(); d.map(o).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip();
    g.transform(a, b, c, e, u0 - a * x0 - c * y0, v0 - b * x0 - e * y0); g.drawImage(img, 0, 0); g.restore(); };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const at = (x, y) => [f(x / N, y / N), [(x / N) * W, (y / N) * H]], A = at(i, j), B = at(i + 1, j), C = at(i + 1, j + 1), D = at(i, j + 1);
    tri([A[0], B[0], C[0]], [A[1], B[1], C[1]]); tri([A[0], C[0], D[0]], [A[1], C[1], D[1]]);
  }
}

// ctx: { openSheet, $, $$, ic, esc, toast }   src: a photo to start with (or none)   onSave(text): keep the result on the item
export function centerSheet({ openSheet, $, $$, ic, toast }, { src, onSave } = {}) {
  let img = null, url = "", q = null, m = { l: 0.06, r: 0.94, t: 0.045, b: 0.955 }, back = false;
  const free = () => { if (url) URL.revokeObjectURL(url); url = ""; };
  openSheet("", (r) => {
    const pick = (why = "") => {
      r.innerHTML = `<h3>Centering check</h3><p class="lead">Take the photo straight on, with the whole card showing. Free, no scan used.</p>
        <label class="btn" style="display:flex;justify-content:center">${ic("camera")}Choose a photo<input type="file" id="cnF" accept="image/*" style="position:absolute;opacity:0;width:1px;height:1px"></label><div class="cpnote bad" role="status">${why}</div>`;
      $("#cnF", r).onchange = (e) => { const f = e.target.files[0]; if (f) { free(); url = URL.createObjectURL(f); load(url); } };
    };
    const load = (s) => { r.innerHTML = `<div class="sub">Opening the photo…</div>`; const p = new Image(); p.onload = () => { if (!r.isConnected) return; img = p; q = null; corners(); }; p.onerror = () => pick("That photo wouldn't open. Try another one."); p.src = s; };
    // Drag anything with a data-h: a round close-up shows what's under the finger.
    const drag = (box, draw, move) => {
      const loupe = $(".cnl", r), lc = loupe.getContext("2d");
      const see = (e, h) => { const b = box.getBoundingClientRect(); move(h, Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)));
        const [im, x, y, sw] = draw(h); lc.fillStyle = "#000"; lc.fillRect(0, 0, 120, 120); lc.drawImage(im, x - sw / 2, y - sw / 2, sw, sw, 0, 0, 120, 120); lc.strokeStyle = "#a98bff"; lc.beginPath(); if (h !== "t" && h !== "b") { lc.moveTo(60, 0); lc.lineTo(60, 120); } if (h !== "l" && h !== "r") { lc.moveTo(0, 60); lc.lineTo(120, 60); } lc.stroke();
        loupe.style.left = e.clientX - b.left < b.width / 2 ? "auto" : "6px"; loupe.style.right = e.clientX - b.left < b.width / 2 ? "6px" : "auto"; loupe.hidden = false; };
      $$("[data-h]", box).forEach((el) => {
        el.onpointerdown = (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); see(e, el.dataset.h); el.onpointermove = (x) => see(x, el.dataset.h); };
        el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; loupe.hidden = true; };
        el.onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); move(el.dataset.h, null, null, d); };
      });
    };
    const corners = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      if (!q) { const cw = Math.min(w * 0.84, h * 0.84 * (W / H)), ch = cw * (H / W), x = (w - cw) / 2, y = (h - ch) / 2; q = [[x, y], [x + cw, y], [x + cw, y + ch], [x, y + ch]]; }
      r.innerHTML = `<h3>1. Drag the dots to the card's corners</h3><div class="cnb" style="aspect-ratio:${w}/${h};max-width:min(100%,calc(56vh * ${w / h}))"><canvas class="cnp"></canvas><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polygon fill="none" stroke="#a98bff" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>${q.map((_, k) => `<button class="cnd" data-h="${k}" aria-label="${["Top left", "Top right", "Bottom right", "Bottom left"][k]} corner"></button>`).join("")}<canvas class="cnl" width="120" height="120" hidden></canvas></div>
        <button class="btn" id="cnN">Next: the border</button><button class="btn ghost" id="cnO">Different photo</button>`;
      const box = $(".cnb", r), cv = $(".cnp", r), k = Math.min(1, 1200 / Math.max(w, h)); cv.width = w * k; cv.height = h * k; cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      const place = () => { $("polygon", box).setAttribute("points", q.map((p) => p.join()).join(" ")); $$(".cnd", box).forEach((d, i) => { d.style.left = (q[i][0] / w) * 100 + "%"; d.style.top = (q[i][1] / h) * 100 + "%"; }); };
      drag(box, (i) => [img, q[i][0], q[i][1], Math.max(w, h) / 9], (i, x, y, d) => { q[i] = d ? [Math.min(w, Math.max(0, q[i][0] + d[0] * w / 500)), Math.min(h, Math.max(0, q[i][1] + d[1] * w / 500))] : [x * w, y * h]; place(); }); place();
      $("#cnO", r).onclick = () => pick(); $("#cnN", r).onclick = () => (goodQuad(q) ? border() : toast("Put each dot on its own corner"));
    };
    const border = () => {
      r.innerHTML = `<h3>2. Drag the lines to the edge of the picture</h3><p class="lead">Each line goes where the border stops and the printed frame starts.</p><div class="cnb" style="aspect-ratio:${W}/${H};max-width:min(100%,calc(52vh * ${W / H}))"><canvas class="cnp"></canvas>${["l", "r", "t", "b"].map((h) => `<button class="cnx ${h === "l" || h === "r" ? "v" : "h"}" data-h="${h}" aria-label="${{ l: "Left", r: "Right", t: "Top", b: "Bottom" }[h]} border"></button>`).join("")}<canvas class="cnl" width="120" height="120" hidden></canvas></div>
        <div class="cnr" role="status"></div><div class="chips" style="justify-content:center"><button class="chip" data-bk="0">Front</button><button class="chip" data-bk="1">Back</button></div>
        ${onSave ? `<button class="btn" id="cnS">Save to this item</button>` : ""}<button class="btn ghost" id="cnC">Fix the corners</button><div class="cpnote">An estimate from your photo. Graders also check corners, edges and surface. Full-art cards with no border can't be measured this way.</div>`;
      const box = $(".cnb", r), cv = $(".cnp", r); flatten(img, q, cv); let c;
      const place = () => { for (const h of ["l", "r"]) $(`[data-h=${h}]`, box).style.left = m[h] * 100 + "%"; for (const h of ["t", "b"]) $(`[data-h=${h}]`, box).style.top = m[h] * 100 + "%";
        c = centering({ l: m.l, r: 1 - m.r, t: m.t, b: 1 - m.b }); const g = topGrade(c, back);
        $(".cnr", r).innerHTML = `<div><small>Left / right</small><b>${say(c.lr)}</b></div><div><small>Top / bottom</small><b>${say(c.tb)}</b></div><p class="${g === "10" ? "ok" : g ? "mid" : "bad"}">${g === "10" ? "Centered enough for a 10" : g ? "Off for a 10, fine for a 9" : "Likely too far off for a 9"}</p>`;
        $$("[data-bk]", r).forEach((b) => b.classList.toggle("on", (b.dataset.bk === "1") === back)); };
      const keep = { l: (v) => Math.min(m.r - 0.05, v), r: (v) => Math.max(m.l + 0.05, v), t: (v) => Math.min(m.b - 0.05, v), b: (v) => Math.max(m.t + 0.05, v) };
      drag(box, (h) => [cv, h === "l" || h === "r" ? m[h] * W : W / 2, h === "l" || h === "r" ? H / 2 : m[h] * H, 90], (h, x, y, d) => { const side = h === "l" || h === "r"; m[h] = Math.min(1, Math.max(0, keep[h](d ? m[h] + (side ? d[0] / W : d[1] / H) : side ? x : y))); place(); }); place();
      $$("[data-bk]", r).forEach((b) => (b.onclick = () => { back = b.dataset.bk === "1"; place(); })); $("#cnC", r).onclick = corners;
      if (onSave) $("#cnS", r).onclick = async (e) => { e.target.disabled = true; try { await onSave(`${back ? "Back" : "Front"} ${say(c.lr)} left/right, ${say(c.tb)} top/bottom`, back); } catch (x) { toast(x.message); e.target.disabled = false; } };
    };
    src ? load(src) : pick();
  }, { onClose: free });
}
