# Kuasir — apps/web

Implementasi awal (MVP) dari spesifikasi di `/doc`. Ini **bukan** Fase 0–10 lengkap —
lihat "Yang sudah ada" dan "Yang belum" di bawah sebelum menilai terhadap PRD.

## Kenapa buildless (bukan Vite seperti di Tech_stack_dan_arsitektur.md)

Dokumen arsitektur menetapkan React + Vite + TypeScript + Tailwind + Dexie. Lingkungan
tempat kode ini ditulis tidak punya akses `npm install` (registry diblokir), jadi app
ini ditulis sebagai ES module polos yang dimuat langsung oleh browser lewat
`<script type="module">`, dengan React-compatible **Preact + htm** dan **@supabase/supabase-js**
dimuat dari CDN (`esm.sh`) saat *browser pengguna* membukanya — bukan saat build.

Konsekuensi:
- Tidak perlu langkah build sama sekali: `apps/web` bisa langsung di-deploy sebagai
  folder statis (Cloudflare Pages / GitHub Pages / `python -m http.server`).
- Tidak ada Tailwind; gaya "Kontras tegas" (huruf besar, kontras tinggi) ditulis tangan
  di `src/style.css` dengan token yang sama (warna, ukuran huruf).
- **Aplikasi ini online-only.** `src/offline.js` sudah punya skema Dexie (antrean
  kirim `outbox`, cache baca) dan jam terkoreksi (`correctedNow`, lewat RPC
  `health_ping`) — tapi cuma kerangka, belum dipakai `createSale`/KasirScreen. Modul
  M18 (sinkron offline penuh: `sync_push`/`sync_pull`, retry, Web Locks) belum
  dikerjakan — itu Fase 3.
- Begitu lingkungan punya akses npm, proyek ini bisa dimigrasi ke stack Vite penuh
  sesuai dokumen tanpa mengubah skema Supabase; domain logic (`src/domain/*.ts` di
  root repo) sudah dipakai sebagai rujukan saat menulis ulang `apps/web/src/lib.js`.

## Yang sudah ada
- Login + pendaftaran toko (Supabase Auth email/password, 1 pemilik per toko).
- Kasir: cari/pilih produk, keranjang, bayar tunai (kembalian + tombol nominal cepat),
  QRIS/transfer (dicatat manual, tanpa rekonsiliasi), kasbon, saldo.
- Produk: tambah/ubah/arsip, harga & stok dasar (belum multi-satuan/promo/barcode).
- Pelanggan & kasbon: daftar pelanggan, bayar kasbon (FIFO sederhana — belum alokasi
  per utang).
- Laci: buka/tutup sesi, hitung uang seharusnya, catat selisih.
- Laporan hari ini: omzet, laba kotor, per metode bayar, daftar transaksi.
- Skema Postgres (`/supabase/migrations`) dengan RLS per toko dan RPC `create_sale`
  atomik (stok & kasbon ikut terupdate dalam satu transaksi).

## Yang belum (lihat Roadmap_implementasi.md untuk urutan penuh)
Device & PIN offline per anggota, mode sederhana/lengkap, multi-satuan & promo harga,
barcode & scan kamera, cetak struk, offline/sinkron (M18), banyak laci/serah terima
segmen, kulakan & supplier, stok lanjutan (opname/FEFO), titipan & PPOB, retur &
pembatalan, target & notifikasi, admin/paket/billing. Semua di luar scope commit ini.

## Menjalankan
Tidak ada build. Buka `apps/web/index.html` lewat server statis apa pun (butuh HTTP,
bukan `file://`, karena service worker & ES module):

```
cd apps/web && python3 -m http.server 8080
```

lalu buka `http://localhost:8080`. Supabase URL + anon key ada di `src/config.js`
(anon key memang publik by design; akses data diatur RLS).

## Deploy
Static hosting apa pun yang bisa menyajikan folder ini apa adanya (Cloudflare Pages,
GitHub Pages, Netlify) — root direktori = `apps/web`, tanpa build command.
