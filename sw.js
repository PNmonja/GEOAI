/* OQTHERA — offline-first shell and local-result support. */
const CACHE_NAME = "oqthera-offline-v17";
const APP_SHELL = [
  "/GEOAI/", "/GEOAI/index.html",
  "/GEOAI/privacidad.html", "/GEOAI/seguridad.html", "/GEOAI/SECURITY.html",
  "/GEOAI/styles.css", "/GEOAI/disciplinas.css", "/GEOAI/botanica.css",
  "/GEOAI/app.js", "/GEOAI/local-science-records.js", "/GEOAI/commons-gallery.js", "/GEOAI/mineral-images.js",
  "/GEOAI/gateway-config.js", "/GEOAI/identificacion-visual.js",
  "/GEOAI/botanica-interactiva.js", "/GEOAI/paleontologia-interactiva.js",
  "/GEOAI/manifest.webmanifest",
  "/GEOAI/assets/oqthera-mark.svg", "/GEOAI/assets/oqthera-app-icon.svg",
  "/GEOAI/assets/oqthera-emblem.svg",
  "/GEOAI/data/minerals.json", "/GEOAI/data/mineral-classes.json",
  "/GEOAI/botanica.html", "/GEOAI/botanica-ia.html",
  "/GEOAI/botanica-registro.html", "/GEOAI/botanica-anatomia.html",
  "/GEOAI/botanica-clasificacion.html", "/GEOAI/botanica-ecosistemas.html",
  "/GEOAI/botanica-fichas.html", "/GEOAI/botanica-identificacion.html",
  "/GEOAI/paleontologia.html", "/GEOAI/paleontologia-archivo.html",
  "/GEOAI/mineralogia.html", "/GEOAI/rutas.html", "/GEOAI/identificacion-visual.html"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache individually so one optional page cannot block installation.
    await Promise.all(APP_SHELL.map(async path => {
      try {
        const response = await fetch(path, { cache: "reload" });
        if (response.ok) await cache.put(path, response);
      } catch (_) {
        // The currently available shell remains installable if an optional asset fails.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith("oqthera-") && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Navigations: network first for updates, cached page (or home) when offline.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (_) {
        return (await cache.match(request))
          || (await cache.match(url.pathname))
          || (await cache.match("/GEOAI/index.html"))
          || new Response("OQTHERA está sin conexión. Abre primero la aplicación con internet para guardar sus archivos.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
      }
    })());
    return;
  }

  // Keep the public gateway URL fresh when it is changed after deployment.
  if (url.pathname === "/GEOAI/gateway-config.js") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { cache: "no-store" });
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (_) {
        return (await cache.match(request)) || Response.error();
      }
    })());
    return;
  }

  // Local scripts, styles, data and images: cache first, refresh in background.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    const refresh = fetch(request).then(response => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    }).catch(() => null);
    if (cached) {
      event.waitUntil(refresh);
      return cached;
    }
    return (await refresh) || Response.error();
  })());
});
