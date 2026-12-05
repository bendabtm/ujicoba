# Kasir Warung (kode aplikasi)

Dokumen di `../doc` adalah sumber kebenaran; baca `../doc/README.md` dulu. Bila kode dan dokumen berbeda, perbaiki dokumennya terlebih dulu.

## Status

| Bagian | Fase Roadmap | Status |
|---|---|---|
| Inti hitung uang: `src/domain` (uang, satuan/timbang, harga, keranjang, bayar tunai + receh + potongan kecil) | Fase 0, 2, 5 (sebagian) | Selesai, 17 uji lulus |
| Kerangka PWA (Vite, React, Tailwind, token desain, Dexie, antrean kirim) | Fase 0 | Belum: butuh `npm install` |
| Layar Kasir dan Bayar | Fase 2, 5 | Belum |

## Menjalankan uji inti

Tanpa instal paket, cukup Node 22.18 atau lebih baru:

```
cd app
npm run test:core
```

## Aturan kode

- Semua uang bilangan bulat rupiah; tidak ada float di jalur uang. Modal memakai 1/100 rupiah (`_c100`) di lapisan data.
- Fungsi di `src/domain` murni (tanpa I/O) dan setiap aturan ditandai dengan kode BR/FR dokumen.
- Setiap perubahan aturan hitung wajib disertai uji yang mengutip contoh angka di dokumen.
