// Service worker minimal: cache aset shell untuk buka cepat/offline.
// Catatan: ini bukan strategi offline-first penuh (M18) — belum ada antrean kirim/Dexie.
// Memenuhi "PWA dapat dipasang & buka offline" di Fase 0, bukan sinkron transaksi offline.
const CACHE = "kuasir-shell-v2";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./src/style.css",
  "./src/app.js",
  "./src/lib.js",
  "./src/supabase.js",
  "./src/config.js",
  "./src/offline.js",
  "./public/logo.png",
  "./public/icons/icon-192.png",
  "./public/icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return; // esm.sh/Supabase: biar jaringan yang tangani
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => hit))
  );
});
