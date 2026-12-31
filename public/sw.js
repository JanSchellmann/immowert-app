// Minimaler Service Worker: macht die App installierbar und offline lauffähig.
// App-Hülle (HTML, JS, CSS, Icons) wird gecacht. Backend-Aufrufe (andere
// Herkunft) laufen immer übers Netz, werden nie gecacht.
const CACHE = "immowert-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Backend/API: immer Netz

  // Seitenaufrufe und die Laufzeit-Konfiguration: Netz zuerst, damit eine
  // geänderte Backend-Adresse sofort greift; bei Offline die gecachte Hülle.
  if (req.mode === "navigate" || url.pathname.endsWith("/app-config.json")) {
    e.respondWith((async () => {
      try {
        const net = await fetch(req);
        const c = await caches.open(CACHE);
        c.put(req, net.clone());
        return net;
      } catch {
        return (await caches.match(req)) ||
               (await caches.match(self.registration.scope)) ||
               Response.error();
      }
    })());
    return;
  }

  // Statische Dateien: Cache zuerst, sonst Netz und ablegen
  e.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) return cached;
    try {
      const net = await fetch(req);
      if (net.ok && net.type === "basic") {
        const c = await caches.open(CACHE);
        c.put(req, net.clone());
      }
      return net;
    } catch {
      return cached || Response.error();
    }
  })());
});
