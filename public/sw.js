/* PriceTracked service worker v2: offline shell, immutable static cache and Web Push.
 *
 * Strategy:
 *  - /_next/static/*           cache-first (content-hashed, immutable)
 *  - icons / manifest / fonts  stale-while-revalidate
 *  - /offline                  precached static fallback for navigations
 *  - HTML / RSC / /api/*       network-only (never cache personalized or live data)
 */
const SW_VERSION = "v2.3.10";
const STATIC_CACHE = `pricetracked-static-${SW_VERSION}`;
const ASSET_CACHE = `pricetracked-assets-${SW_VERSION}`;
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(ASSET_CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" })))
      .catch(() => undefined)
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const keep = new Set([STATIC_CACHE, ASSET_CACHE]);
      await Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
  }
});

function isStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/");
}

function isRevalidatedAsset(url) {
  return (
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/manifest.json" ||
    url.pathname.startsWith("/_next/static/media/")
  );
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached || network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API, auth or RSC requests - always live.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(ASSET_CACHE);
        const offline = await cache.match(OFFLINE_URL);
        return offline || new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
      })
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (isRevalidatedAsset(url)) {
    event.respondWith(staleWhileRevalidate(request));
  }
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "PriceTracked", body: event.data ? event.data.text() : "" };
  }
  const title = typeof payload.title === "string" ? payload.title : "PriceTracked";
  const body = typeof payload.body === "string" ? payload.body : "A tracked price changed.";
  let url = "/";
  if (typeof payload.url === "string" && payload.url) {
    try {
      const parsed = new URL(payload.url, self.location.origin);
      if (parsed.origin === self.location.origin) {
        url = parsed.pathname + parsed.search + parsed.hash;
      }
    } catch {
      url = "/";
    }
  }
  const tag = typeof payload.tag === "string" ? payload.tag : undefined;
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clientList) {
        if (client.url === target && "focus" in client) return client.focus();
      }
      return self.clients.openWindow(target);
    })()
  );
});
