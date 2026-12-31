const CACHE_VERSION = "staffroom-shell-v6";
const LOCAL_DEV_HOST = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname);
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
  if (LOCAL_DEV_HOST) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await cache.addAll(CACHE_URLS);
      await cacheOfflinePageAssets(cache);
    })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  if (LOCAL_DEV_HOST) {
    event.waitUntil(self.clients.claim());
    return;
  }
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

  // Next.js development chunks can change without their URLs changing.
  // Let the dev server serve them directly on local development hosts.
  if (LOCAL_DEV_HOST) return;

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

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "Staffroom", body: event.data ? event.data.text() : "You have a new notification." };
  }
  const notification = self.registration.showNotification(payload.title || "Staffroom", {
      body: payload.body || "You have a new notification.",
      icon: "/icons/staffroom-192.png",
      badge: "/icons/staffroom-180.png",
      tag: payload.tag || "staffroom-notification",
      data: { url: payload.url || "/" },
    });
  const badgeCount = Number(payload.badgeCount);
  const appBadge = self.navigator?.setAppBadge;
  const updateBadge = appBadge
    ? appBadge.call(self.navigator, Number.isFinite(badgeCount) && badgeCount > 0 ? badgeCount : 1)
    : Promise.resolve();
  event.waitUntil(Promise.all([notification, updateBadge]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destination = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => client.url.startsWith(self.location.origin));
    if (existing) {
      await existing.navigate(destination);
      return existing.focus();
    }
    return self.clients.openWindow(destination);
  })());
});
