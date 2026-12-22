const cacheName = "strength-v5";
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        ["./", "./index.html", "./manifest.json", "./icon.png"].map(
          (url) => new Request(url, { cache: "reload" }),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await caches.delete("strength-v1");
      await caches.delete("strength-v2");
      await caches.delete("strength-v3");
      await caches.delete("strength-v4");
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    new URL(request.url).origin !== location.origin
  )
    return;
  event.respondWith(
    fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      return (
        (await cache.match(request, { ignoreSearch: true })) || Response.error()
      );
    }),
  );
});
