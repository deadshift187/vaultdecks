// Caches the app shell so it opens from the home screen. API calls and photos always go to the network.
const SHELL = "vi-shell-v327";
// The database library comes from esm.sh (another site). Kept in its own cache so the app still starts offline.
const LIB = "vi-lib-v1";
const FILES = ["./", "./index.html", "./app.css", "./app.js", "./data.js", "./icons.js", "./scan.js", "./cams.js", "./slabcheck.js", "./barread.js", "./stage.js", "./rt.js", "./outbox.js", "./overlay.html", "./certhunt.js", "./certpage.js", "./wheel.js", "./wheeltalk.js", "./numbers.js", "./shop.js", "./ask.js", "./allowance.js", "./tocloud.js", "./ordersplit.js", "./sharedorder.js", "./market.js", "./gradepicks.js", "./offapp.js", "./confidence.js", "./searchq.js", "./merge.js", "./importlist.js", "./centering.js", "./aftersave.js", "./runorder.js", "./trade.js", "./saleq.js", "./explorematch.js", "./explorepics.js", "./checkrules.js", "./config.js", "./manifest.webmanifest", "./icon.svg", "./vd-logo.png", "./privacy.html", "./terms.html", "./support.html", "./legal.js"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))); });
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && k !== LIB).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === "GET" && u.hostname === "esm.sh") {   // pinned library files never change: cache first, refresh in the background
    e.respondWith(caches.open(LIB).then(async (c) => {
      const hit = await c.match(e.request);
      const net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
      return hit || (await net) || Response.error();
    }));
    return;
  }
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // "no-cache" = ask the server if it changed (a tiny check), so a fresh publish never mixes new files with 10-minute-old ones.
  e.respondWith(fetch(e.request, { cache: "no-cache" }).catch(() => caches.match(e.request, { ignoreSearch: e.request.mode === "navigate" })));
});
