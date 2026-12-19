const CACHE_VERSION = "staffroom-shell-v2";
const OFFLINE_URL = "/offline";
const CACHE_URLS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/staffroom-180.png",
  "/icons/staffroom-192.png",
  "/icons/staffroom-512.png",
  "/icons/staffroom-maskable-512.png",
];

async function cacheOfflinePageAssets(cache) {
  const offlinePage = await cache.match(OFFLINE_URL);
  if (!offlinePage) return;
  const html = await offlinePage.text();
  const assetUrls = [...new Set(
    [...html.matchAll(/(?:src|href)=["'](\/_next\/static\/[^"']+)["']/g)]
      .map((match) => match[1]),
  )];
  await Promise.all(assetUrls.map(async (assetUrl) => {
    const response = await fetch(assetUrl);
    if (response.ok) await cache.put(assetUrl, response);
  }));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await cache.addAll(CACHE_URLS);
      await cacheOfflinePageAssets(cache);
    })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("staffroom-shell-") && key !== CACHE_VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match(OFFLINE_URL);
        return cached || Response.error();
      }),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      }),
    );
  }
});
