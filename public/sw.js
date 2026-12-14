const CACHE_NAME = "mgwifi-cache-v1";
const APP_SHELL = [
  "/",
  "/abonnes",
  "/paiements",
  "/echeances",
  "/impayes",
  "/frais",
  "/historique",
  "/rapports",
  "/parametres",
  "/manifest.json",
  "/icons/icon-192.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first avec fallback cache pour pages & GET API (consultation hors ligne)
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && (url.pathname.startsWith("/api/") || req.mode === "navigate" || url.pathname.startsWith("/_next/static/"))) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        if (req.mode === "navigate") {
          const fallback = await caches.match("/");
          if (fallback) return fallback;
        }
        return new Response(
          JSON.stringify({
            offline: true,
            error: "Connexion Starlink indisponible et aucune donnée en cache pour cette requête.",
          }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        );
      })
  );
});
