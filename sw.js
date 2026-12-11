/* skwyd hub POS — keeps the register's files on the device so it opens without internet.
   Network first (always the latest version when online), cached copy when offline. */
const CACHE = "skwyd-pos-v452";

const FILES = [];   // the POS is only the Android app now (it carries its own files), so nothing is kept offline here
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if(e.request.method !== "GET" || u.origin !== location.origin) return;           // Supabase calls are never cached here
  const name = u.pathname.split("/").pop() || "index.html";
  if(!FILES.includes(name)) return;                                                 // back office & ordering page untouched
  e.respondWith(fetch(u.href, { cache:"no-cache" }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
// order-status notifications from the web ordering page: tapping one opens (or focuses) the order tracker
self.addEventListener("notificationclick", e => { e.notification.close(); const url = (e.notification.data && e.notification.data.url) || "/";
  const page = u => { try { return new URL(u, self.location.origin).pathname; } catch (x) { return ""; } };   // the same ordering page (its address), whatever its #track=…
  e.waitUntil(self.clients.matchAll({ type:"window", includeUncontrolled:true }).then(cs => { const c = cs.find(x => page(x.url) === page(url)); if(c){ c.navigate?.(url).catch(() => {}); return c.focus(); } return self.clients.openWindow(url); })); });
