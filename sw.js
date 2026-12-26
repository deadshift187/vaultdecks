// Caches the app shell so it opens from the home screen. API calls and photos always go to the network.
const SHELL = "vi-shell-v265";
// The database library comes from esm.sh (another site). Kept in its own cache so the app still starts offline.
const LIB = "vi-lib-v1";
const FILES = ["./", "./index.html", "./app.css", "./app.js", "./data.js", "./icons.js", "./scan.js", "./cams.js", "./slabcheck.js", "./barread.js", "./stage.js", "./certhunt.js", "./certpage.js", "./wheel.js", "./shop.js", "./ask.js", "./allowance.js", "./tocloud.js", "./ordersplit.js", "./sharedorder.js", "./market.js", "./gradepicks.js", "./offapp.js", "./confidence.js", "./searchq.js", "./merge.js", "./explorematch.js", "./explorepics.js", "./checkrules.js", "./config.js", "./manifest.webmanifest", "./icon.svg", "./vd-logo.png", "./privacy.html", "./terms.html", "./support.html", "./legal.js"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES))); });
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
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
