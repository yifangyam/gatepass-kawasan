const CACHE_NAME = "apaska-gatepass-v1";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./background.jpg",
  "./favicon.ico",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Cache aset lokal yang membentuk aplikasi. Satu file yang belum tersedia
      // tidak boleh menggagalkan seluruh proses instalasi service worker.
      await Promise.all(APP_SHELL.map(async (url) => {
        try {
          const response = await fetch(url, { cache: "reload" });
          if (response.ok) await cache.put(url, response);
        } catch (error) {
          // Aset akan dicoba lagi saat aplikasi dibuka dengan internet.
        }
      }));
      await self.skipWaiting();
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys
        .filter((key) => key.startsWith("apaska-gatepass-") && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Jangan pernah cache request POST/form, termasuk pengiriman ke Apps Script.
  if (request.method !== "GET") return;

  // CDN html2pdf: coba jaringan dahulu, gunakan cache jika sedang offline.
  if (url.origin !== self.location.origin) {
    if (url.hostname === "cdnjs.cloudflare.com") {
      event.respondWith(
        fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        }).catch(() => caches.match(request))
      );
    }
    return;
  }

  // Navigasi: jaringan dahulu agar pengguna mendapat versi terbaru;
  // jika offline, tampilkan index yang tersimpan.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
        }
        return response;
      }).catch(async () => {
        return (await caches.match(request)) ||
               (await caches.match("./index.html")) ||
               new Response("APASKA sedang offline. Hubungkan internet lalu coba lagi.",
                 { headers: { "Content-Type": "text/plain; charset=utf-8" } });
      })
    );
    return;
  }

  // Aset lokal: cache-first, lalu ambil dari jaringan jika belum tersimpan.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
