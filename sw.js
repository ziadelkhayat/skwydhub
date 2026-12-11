/* skwyd hub service worker, registered by the online ordering page (ta/order-app.html).
   It shows order-status notifications; it keeps no files offline. */

self.addEventListener("install", () => self.skipWaiting());
// caches left by older versions (the POS used to be kept offline here) are removed
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// order-status notifications from the web ordering page: tapping one opens (or focuses) the order tracker.
// Ordering pages live at /<brand address>, so a tab on the same page is preferred, then any tab of this site.
self.addEventListener("notificationclick", e => { e.notification.close(); const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href, path = new URL(url).pathname;
  e.waitUntil(self.clients.matchAll({ type:"window", includeUncontrolled:true }).then(cs => { const mine = cs.filter(x => new URL(x.url).origin === self.location.origin), c = mine.find(x => new URL(x.url).pathname === path) || mine[0];
    if(c){ c.navigate?.(url).catch(() => {}); return c.focus(); } return self.clients.openWindow(url); })); });
