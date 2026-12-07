const CACHE_APP = "oqthera-app-v8";
const CACHE_MODEL = "oqthera-modelo-v2";
const ACTIVE_CACHES = [CACHE_APP, CACHE_MODEL];
const APP_SHELL = [
  "/GEOAI/",
  "/GEOAI/index.html",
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
    caches.open(CACHE_APP)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => (key.startsWith("oqthera-shell-") || key.startsWith("oqthera-app-") || key.startsWith("oqthera-modelo-")) && !ACTIVE_CACHES.includes(key))
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  const url = new URL(request.url);
  if (url.pathname.includes("/modelo/")) {
    event.respondWith((async () => {
      // Network-first: no crea una caché vacía ante un 404 y actualiza
      // el modelo almacenado cuando hay una respuesta correcta.
      const cached = await caches.match(request);
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_MODEL);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        return cached || Response.error();
      }
    })());
    return;
  }

  event.respondWith(
    fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_APP).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() =>
      caches.match(request).then(cached =>
        cached || (request.mode === "navigate" ? caches.match("/GEOAI/index.html") : Response.error())
      )
    )
  );
});
