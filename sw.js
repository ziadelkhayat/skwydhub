/* skwyd hub service worker, registered by the online ordering page (order.html).
   It shows order-status notifications; it keeps no files offline. */

self.addEventListener("install", () => self.skipWaiting());
// caches left by older versions (the POS used to be kept offline here) are removed
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// order-status notifications from the web ordering page: tapping one opens (or focuses) the order tracker
self.addEventListener("notificationclick", e => { e.notification.close(); const url = (e.notification.data && e.notification.data.url) || "order.html";
  e.waitUntil(self.clients.matchAll({ type:"window", includeUncontrolled:true }).then(cs => { const c = cs.find(x => x.url.includes("order.html")); if(c){ c.navigate?.(url).catch(() => {}); return c.focus(); } return self.clients.openWindow(url); })); });
