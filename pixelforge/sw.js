const prefix = 'PixelForge-' + self.registration.scope + '-',
  version = prefix + '3'
const assets =
  './ index.html style.css app.js engine.js gpu.js worker.js controls.js storage.js session.js typography.js lettering.js fonts.js catalog.js faces1.bin faces2.bin faces3.bin faces4.bin faces5.bin FONT-LICENSES.txt export.js encode.js lake.jpg 192.png 512.png app.webmanifest'.split(
    ' ',
  )
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) =>
        c.addAll(
          assets.map(
            (path) =>
              new Request(new URL(path, self.registration.scope), {
                cache: 'reload',
              }),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  )
self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(prefix) && k !== version)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => clients.claim()),
  )
self.onfetch = (e) => {
  if (
    e.request.method === 'GET' &&
    e.request.url.startsWith(self.registration.scope)
  )
    e.respondWith(
      caches
        .open(version)
        .then((c) => c.match(e.request, { ignoreSearch: true }))
        .then((hit) => hit || fetch(e.request)),
    )
}
