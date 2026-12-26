// Slab barcode reader. Grading labels print a short, thin barcode right next to a dark edge, which general readers mostly miss.
// This one walks many lines across the picture, sets black/white from the few pixels around each spot (glare and shadow safe),
// and only answers when two lines agree. CGC and new PSA = Code 128 (has its own checksum). Older PSA = Interleaved 2 of 5, 8 digits.
export const P128 = "212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232".match(/.{6}/g)
  .map((s) => [...s].map(Number));
const STOP = [2, 3, 3, 1, 1, 1, 2];
const ITF = ["00110", "10001", "01001", "11000", "00101", "10100", "01100", "00011", "10010", "01010"];

// how far 6 measured widths are from a pattern, in modules. Edge-to-edge pairs count most: ink spread and blur don't move them.
function off(r, at, pat, unit) {
  let d = 0;
  for (let i = 0; i < pat.length; i++) { const a = r[at + i] / unit; d += 0.35 * Math.abs(a - pat[i]); if (i) d += Math.abs(a + r[at + i - 1] / unit - pat[i] - pat[i - 1]); }
  return d;
}
const sum = (r, a, n) => { let s = 0; for (let i = 0; i < n; i++) s += r[a + i]; return s; };

// r = run lengths, dark first at even spots
function code128(r) {
  for (let s = 0; s + 25 < r.length; s += 2) {
    const u = sum(r, s, 6) / 11; let set = 0, best = 1.6;
    for (const c of [103, 104, 105]) { const d = off(r, s, P128[c], u); if (d < best) { best = d; set = c; } }
    if (!set || (s && r[s - 1] < u * 3)) continue;
    const v = [set]; let at = s + 6, ok = false;
    while (at + 6 < r.length && v.length < 24) {
      const w = sum(r, at, 6) / 11; if (w < u * 0.75 || w > u * 1.33) break;
      if (v.length > 3 && off(r, at, STOP, sum(r, at, 7) / 13) < 1.9) { ok = true; break; }
      let b = 1.9, k = -1; for (let c = 0; c < 103; c++) { const d = off(r, at, P128[c], w); if (d < b) { b = d; k = c; } }
      if (k < 0) break; v.push(k); at += 6;
    }
    if (!ok) continue;
    const chk = v.pop(); if (v.reduce((t, x, i) => t + x * (i || 1), 0) % 103 !== chk) continue;
    let t = "", m = set; for (const x of v.slice(1)) { if (x === 99 && m !== 105) m = 105; else if (x === 100 && m !== 104) m = 104; else if (x === 101 && m !== 103) m = 103; else if (m === 105) t += x < 100 ? String(x).padStart(2, "0") : ""; else if (x < 96) t += String.fromCharCode(x + 32); }
    if (t) return { text: t, format: "code_128" };
  }
  return null;
}
function itf(r) {   // exactly 8 digits: start (4 narrow), 4 x 10 widths, stop (wide, narrow, narrow)
  for (let s = 0; s + 47 <= r.length; s += 2) {
    const n = sum(r, s, 4) / 4; if ((s && r[s - 1] < n * 6) || Math.max(r[s], r[s + 1], r[s + 2], r[s + 3]) > n * 1.6) continue;
    const e = s + 44; if (r[e] < n * 1.6 || r[e + 1] > n * 1.7 || r[e + 2] > n * 1.7 || (e + 3 < r.length && r[e + 3] < n * 6)) continue;
    let t = "";
    for (let k = 0; k < 4 && t !== null; k++) for (const o of [0, 1]) {
      const w = [0, 1, 2, 3, 4].map((i) => r[s + 4 + k * 10 + i * 2 + o]), z = [...w].sort((a, b) => a - b); if (z[3] < z[2] * 1.35) { t = null; break; }
      const d = ITF.indexOf(w.map((x) => (x >= z[3] ? "1" : "0")).join("")); if (d < 0) { t = null; break; } t += d;
    }
    if (t) return { text: t, format: "itf" };
  }
  return null;
}
// one line of brightness -> dark/light runs, edges placed between pixels
function runs(p, n, R) {
  const cut = new Float32Array(n);
  // local middle: min and max over blocks, so it stays fast on phones
  const B = Math.ceil(n / R), lo = new Float32Array(B).fill(255), hi = new Float32Array(B);
  for (let i = 0; i < n; i++) { const b = (i / R) | 0; if (p[i] < lo[b]) lo[b] = p[i]; if (p[i] > hi[b]) hi[b] = p[i]; }
  for (let i = 0; i < n; i++) { const b = (i / R) | 0, a = b ? b - 1 : b, c = b < B - 1 ? b + 1 : b; const l = Math.min(lo[a], lo[b], lo[c]), h = Math.max(hi[a], hi[b], hi[c]); cut[i] = h - l < 24 ? -1 : (l + h) / 2; }
  const segs = []; let r = [], last = 0, dark = false;
  const end = () => { if (r.length > 24) segs.push(r); r = []; dark = false; };
  for (let i = 1; i < n; i++) {
    if (cut[i] < 0) { if (dark || r.length) { r.push(i - last); end(); } continue; }
    const d = p[i] < cut[i]; if (d === dark) continue;
    const a = p[i - 1] - cut[i], b = p[i] - cut[i], x = a === b ? i : i - 1 + Math.min(1, Math.max(0, a / (a - b)));
    if (d && !r.length) { dark = true; last = x; continue; }
    r.push(x - last); last = x; dark = d;
  }
  end(); return segs;
}

// g = brightness (one byte per pixel). want(text, format) says whether it looks like a cert. Returns { text, format } or null.
export function readBars(g, w, h, want = () => true, tilts = [0, 0.09, -0.09, 0.2, -0.2]) {
  const seen = new Map(), step = Math.max(3, Math.round(h / 400)), line = new Float32Array(Math.max(w, h));
  const test = (n) => {
    for (const R of [14, 30]) for (const s of runs(line, n, R)) for (const back of [0, 1]) {
      const r = back ? (s.length % 2 ? [...s] : s.slice(0, -1)).reverse() : s, hit = code128(r) || itf(r); if (!hit || !want(hit.text, hit.format)) continue;
      const k = hit.format + hit.text, c = (seen.get(k) || 0) + 1; seen.set(k, c); if (c >= (hit.format === "itf" ? 3 : 2)) return hit;
    }
    return null;
  };
  for (const t of tilts) for (let y0 = -Math.ceil(Math.max(0, t) * w); y0 < h + Math.max(0, -t) * w; y0 += step) {
    let n = 0; for (let x = 0; x < w; x++) { const y = y0 + t * x, i = y | 0; if (y < 0 || i >= h - 1) { line[n++] = 128; continue; } const f = y - i, q = i * w + x; line[n++] = g[q] * (1 - f) + g[q + w] * f; }
    const hit = test(n); if (hit) return hit;
  }
  return null;
}
// a slab held sideways: turn the picture a quarter and read it again
export function quarter(g, w, h) { const o = new Uint8ClampedArray(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[x * h + (h - 1 - y)] = g[y * w + x]; return o; }
