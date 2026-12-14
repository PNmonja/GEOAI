const CACHE_NAME = "oqthera-shell-v9";
const APP_SHELL = [
  "/GEOAI/",
  "/GEOAI/index.html",
  "/GEOAI/privacidad.html",
  "/GEOAI/RIGHTS_AND_ATTRIBUTION.md",
  "/GEOAI/PRIVACY_COMPLIANCE_CHECKLIST.md",
  "/GEOAI/SECURITY.html",
  "/GEOAI/seguridad.html",
  "/GEOAI/styles.css",
  "/GEOAI/disciplinas.css",
  "/GEOAI/botanica.css",
  "/GEOAI/app.js",
  "/GEOAI/commons-gallery.js",
  "/GEOAI/mineral-images.js",
  "/GEOAI/manifest.webmanifest",
  "/GEOAI/assets/oqthera-mark.svg",
  "/GEOAI/assets/oqthera-app-icon.svg",
  "/GEOAI/data/minerals.json",
  "/GEOAI/data/mineral-classes.json",
  "/GEOAI/botanica.html",
  "/GEOAI/paleontologia.html",
  "/GEOAI/mineralogia.html",
  "/GEOAI/rutas.html"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith("oqthera-shell-") && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() =>
      caches.match(request).then(cached =>
        cached || (request.mode === "navigate" ? caches.match("/GEOAI/index.html") : Response.error())
      )
    )
  );
});
