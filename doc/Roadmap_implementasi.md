# Roadmap Implementasi
**Kasir Warung** · Versi 2.1 · 3 Desember 2026

Seluruh modul M01–M19 (PRD v2.1) dirilis bersamaan sebagai **Versi 1**. Pengerjaan dibagi per fase agar fondasi (kasir, laci, offline) teruji sebelum fitur lain dibangun di atasnya. Fitur di Aturan bisnis bagian 35 adalah rilis berikutnya dan tidak dikerjakan di sini. Setiap fase selesai bila acceptance criteria dan skenario uji terkait lulus.

---

## Fase 0 — Fondasi
- Repositori GitHub, CI (lint, uji, build), Supabase staging & produksi, Cloudflare Pages dengan preview per branch.
- Token Kontras tegas (terang & gelap, 3 ukuran huruf), font Archivo, komponen dasar.
- Modul bersama `money.ts`/`qty.ts` (bilangan bulat, modal 1/100 rupiah) + uji properti.
- Skema Dexie, kerangka antrean kirim, jam terkoreksi.
- Worker cron ping 2 hari.
**Selesai bila:** PWA kosong dapat dipasang di HP Android, terbuka offline, ter-deploy otomatis dari `main`.

## Fase 1 — Toko, Perangkat, Anggota, Izin (M01–M03)
- Migrasi tokos, toko_settings, members (izin jsonb), devices, device_invites, drawers, audit_log; RLS dasar.
- Edge Functions admin-create-toko, device-invite-*, device-register-owner, device-revoke.
- Login foto + PIN offline, ganti penjaga, kunci salah PIN, auto-keluar.
- Kelola anggota: 4 preset peran, izin per anggota, mode Sederhana/Lengkap, log aktivitas.
**Uji:** FR-ADM-01, FR-LOG-01..05, FR-USR-01..04, TS-SEC, TS-ROL, TS-DEV.

## Fase 2 — Produk dan Kasir (M04 sebagian, M05)
- Produk, kategori/sub, kode singkat, multi-satuan, timbang, multi-barcode, barcode toko, arsip, duplikasi.
- Harga: eceran, grosir bertingkat, tipe pelanggan, harga khusus, promo berjangka.
- Kasir HP-first: pencarian fuzzy, scan kamera/scanner, grid favorit 6/8, keranjang, diskon, ubah harga, item bebas, catatan & nama pembeli, tahan/lanjutkan, pintasan keyboard, mode satu tangan, suara kasir.
**Uji:** FR-PRD-01, 03, 04, 08, FR-KSR-01..03, 06..08, TS-KSR, TS-HRG, TS-SAT, TS-TRX-01/03. (FR-KSR-04/05 diuji di Fase 5 karena bergantung pada pembayaran dan pelanggan.)

## Fase 3 — Offline dan Sinkron (M18)
- `sync_push` idempoten untuk kejadian, perubahan master per kolom + `master_changes`, `sync_pull` dengan penyaringan izin.
- Web Locks, percobaan ulang bertahap, status sinkron, batas 7 hari, persistent storage, penundaan pembaruan.
- Penggabungan sesi laci offline, `clock_suspect`.
**Uji:** FR-SYN-01..05, seluruh TS-SYN, NFR-PRF-05 dan NFR-PRF-11. **Gerbang mutu:** fase berikutnya tidak dimulai sebelum TS-SYN-02/03/05/10/13 lulus.

## Fase 4 — Laci dan Sesi (M07)
- Banyak laci bersama, satu laci banyak HP, laci pribadi + tutup buta, serah terima segmen, saldo laci perkiraan, pecahan & peringatan receh, selisih per laci/segmen, rekap per orang.
**Uji:** FR-LAC-01..06, TS-LAC.

## Fase 5 — Pembayaran, Buku Pelanggan, Struk (M06, M08, M16)
- Tunai dengan tombol nominal, kembalian receh 4 pilihan, potongan kecil, QRIS statis + rekonsiliasi, transfer/e-wallet, kasbon, saldo pelanggan, campuran.
- Pelanggan (tipe, preferensi receh, tanggal khusus), kasbon FIFO, jatuh tempo, pemutihan, umur piutang, deposit wadah, kartu piutang PDF, tagih via WhatsApp.
- Pesanan DP (metode bayar `dp`, status pesanan diturunkan), ulangi pesanan; bayar kasbon lama dalam satu layar bayar; pajak termasuk harga.
- Anonimisasi pelanggan (BR-PLG-05).
- Cetak thermal BLE 58/80 mm + jalur cetak browser, template struk, struk WhatsApp, nota tagihan.
- Worker `media-sign` untuk R2.
**Uji:** FR-BYR-01..06, FR-PLG-01, FR-KAS-01..06, FR-KSR-04/05, FR-STR-01..02, FR-WA-01, TS-KMB, TS-KAS, TS-DEP, TS-QRS, TS-STR, TS-TRX-02.

## Fase 6 — Kulakan, Supplier, Stok (M09, M10)
- Supplier + sales + hari kunjungan; barang masuk dengan diskon/ongkir, parsial, foto nota; persetujuan harga pegawai; modal beli terakhir/rata-rata.
- Pesanan ke supplier via WhatsApp, utang supplier + pembayaran gabungan, retur & klaim, sales kanvas, daftar kulakan.
- Mutasi stok, stok minus opsional, penyesuaian beralasan, opname per kategori & bergilir, kedaluwarsa per batch FEFO, selisih stok mencurigakan, isi ulang & wadah.
**Uji:** FR-SUP, FR-BMS, FR-KLK, FR-STK, FR-ISI, TS-STK, TS-SUP, TS-HPP, TS-PMB.

## Fase 7 — Titipan, PPOB, Buku Kas, Pos Pemilik, Retur (M11–M13)
- Penitip, barang titipan, setoran, retur sisa.
- PPOB pencatatan + saldo penyedia, tarik/transfer tunai (layar jasa tersendiri `cash_services`), jasa tanpa stok.
- Buku kas berkategori, pindah laci, laba rugi sederhana.
- Pos pemilik, uang aman diambil, peringatan, grafik modal.
- Retur sebagian, pembatalan, catatan pembalik.
**Uji:** FR-TTP, FR-PPB, FR-JSA, FR-KSK, FR-PMK, FR-RTR, FR-VOD, TS-TTP, TS-PPB, TS-PMK, TS-RTR, TS-VOD.

## Fase 8 — Laporan, Target, Barang Dicari, Cek Harga, Notifikasi (M14, M15, M17)
- Hari ini, semua laporan detail, ekspor Excel/PDF, keterangan perangkat belum sinkron.
- Target harian/bulanan dengan saran.
- Barang dicari & penjualan hilang; mode cek harga & layar pelanggan.
- Web Push + `notify-dispatch`, preferensi notifikasi, ringkasan harian.
**Uji:** FR-LAP, FR-TGT, FR-DCR, FR-CEK, FR-NTF, TS-LAP, TS-TGT, TS-DCR, TS-CEK, TS-NTF.

## Fase 9 — Produk Lanjutan, Pengaturan, Tutorial, Data (M04 sisa, M19)
- Impor/ekspor produk Excel/CSV, harga massal (pratinjau, pembulatan, batal 24 jam), riwayat & peringatan harga, rekomendasi dari margin, label rak.
- Profil toko, hari buku, pajak opsional, tema, printer.
- Tutorial interaktif + data latihan lokal, bantuan "?" per layar.
- Unduh cadangan, ekspor seluruh data, permintaan hapus akun.
**Uji:** FR-PRD-02, 05, 06, 07, FR-SET-01, FR-TUT-01, FR-DAT-01, TS-IMP, TS-TUT, TS-MOD, TS-BAK.

## Fase 10 — Admin, Paket, Pengerasan, Rilis
- Konsol admin, paket Gratis/Manual/Langganan, tenggang → kunci, webhook langganan, akses dukungan (FR-ADM-02, FR-ADM-03).
- Uji kinerja (5.000 barang, 7 hari offline) di HP kelas bawah; audit aksesibilitas; uji printer BLE & klasik, scanner, iPhone.
- **Wajib sebelum toko sungguhan:** cadangan harian ke R2, kebijakan privasi, pemantauan galat.
- UAT lansia (Rencana pengujian bagian 7) dan perbaikan temuan.
**Selesai bila:** kriteria lulus rilis (Rencana pengujian bagian 5) terpenuhi.

## Urutan Ketergantungan

```mermaid
flowchart LR
  F0[F0 Fondasi] --> F1[F1 Perangkat & izin]
  F1 --> F2[F2 Produk & kasir]
  F2 --> F3[F3 Offline & sinkron]
  F3 --> F4[F4 Laci]
  F4 --> F5[F5 Bayar, pelanggan, struk]
  F4 --> F6[F6 Kulakan & stok]
  F5 --> F7[F7 Titipan, PPOB, kas, pemilik, retur]
  F6 --> F7
  F7 --> F8[F8 Laporan, target, notifikasi]
  F6 --> F9[F9 Produk lanjutan, tutorial, data]
  F8 --> F10[F10 Admin & rilis]
  F9 --> F10
```

## Uji Coba Lapangan Setelah Rilis
1. 3–5 warung pertama didampingi langsung; uji printer di lokasi sebelum pemasangan.
2. Pantau status sinkron per perangkat dan cacat Kritis setiap hari selama 2 minggu pertama.
3. Wawancara pemilik hari ke-7 dan ke-30; bandingkan dengan indikator PRD.
