// The grading company's own page for a slab, in a small window under the camera. Their sites refuse to be shown inside
// another page, so on a computer this is a real little browser window, in the iPhone app it's a half-screen page
// (ios-extra/CertSheet.swift), and in a phone's browser it's a button that opens the page.
const HOSTS = ["psacard.com", "cgccards.com", "cgccomics.com", "beckett.com", "gosgc.com", "taggrading.com"];

// The link printed in the slab's own QR code, only when it really goes to a grading company.
export function qrLink(raw) {
  try {
    const u = new URL(String(raw || "").trim());
    if (!/^https?:$/.test(u.protocol) || u.username || u.port || !HOSTS.some((h) => u.hostname === h || u.hostname.endsWith("." + h))) return "";
    u.protocol = "https:"; return u.href;
  } catch { return ""; }
}
export function certPage(cert, grader = "", raw = "") {
  const link = qrLink(raw); if (link) return link;
  const c = String(cert || "").trim(), g = String(grader || "").toUpperCase(), e = encodeURIComponent;
  if (!/^\d{6,12}(-\d{3})?$/.test(c)) return "";
  if (g === "PSA") return `https://www.psacard.com/cert/${e(c)}`;
  if (g === "CGC") return /-\d{3}$/.test(c) ? `https://www.cgccomics.com/certlookup/${e(c)}/` : `https://www.cgccards.com/certlookup/${e(c)}/`;
  if (g === "BGS") return `https://www.beckett.com/grading/card-lookup?item_type=BGS&item_id=${e(c)}`;
  return "";
}

// iPhone app only. Answers when the page goes away: true = swiped down or closed, false = the next slab's page replaced it.
const sheet = () => (globalThis.window?.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.CertSheet) || null;
export const hasSheet = () => !!sheet();
export const showSheet = async (url) => !(await sheet().show({ url }))?.replaced;

export const PAGE_W = 480;
export const roomy = () => matchMedia("(pointer:fine)").matches && innerWidth >= 900;
// Grading sites cut the tie to the window that opened them, so most slabs get a new window on top of the last one.
let win = null;
// true = the page is up. false = the browser wants a tap first (it only allows new windows from a click).
export function showPage(url) {
  try { if (win && !win.closed) { win.location.replace(url); return true; } } catch {}
  const h = Math.max(360, Math.min(620, Math.round(outerHeight * 0.6)));
  win = window.open(url, "vaultcert", `popup,width=${PAGE_W},height=${h},left=${Math.round(screenX + outerWidth - PAGE_W - 12)},top=${Math.round(screenY + outerHeight - h - 12)}`);
  return !!win;
}
export function closePage() { sheet()?.hide().catch(() => {}); try { win?.close(); } catch {} win = null; }
