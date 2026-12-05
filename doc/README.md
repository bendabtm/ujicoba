# Dokumentasi Kasir Warung

Kumpulan dokumen ini adalah sumber kebenaran untuk membangun aplikasi web Kasir Warung (PWA offline-first untuk warung sembako/kelontong). Versi seluruh dokumen: **2.1** (3 Desember 2026).

## Urutan prioritas bila dua dokumen bertentangan

1. **Aturan_bisnis_dan_glosarium.md** (BR-xxx): perilaku bisnis dan istilah. Menang atas dokumen lain untuk soal "apa yang benar".
2. **Model_data.md**: bentuk data, rumus hitung, dan aturan penyimpanan. Menang atas API dan UI untuk soal angka.
3. **Spesifikasi_API.md**: kontrak server dan klien.
4. **Spesifikasi_fungsional___acceptance_criteria.md** (FR-xxx dan AC): kriteria penerimaan per fitur.
5. **UI-UX_dan_wireframe.md**: tata letak, token desain, teks layar.
6. **Dokumen_non-fungsional.md** (NFR-xxx) dan **Tech_stack_dan_arsitektur.md**: target mutu dan teknologi.
7. **Roadmap_implementasi.md** dan **Rencana_pengujian.md** (TS-xxx): urutan kerja dan pengujian. Keduanya tidak boleh mengubah perilaku; bila uji dan aturan bisnis berbeda, perbaiki ujinya.
8. **PRD.md**: latar belakang dan tujuan produk. Rincian di dokumen nomor 1 sampai 7 lebih rinci dan didahulukan.

Dua hal yang selalu berlaku: kerahasiaan dan keamanan di Tech_stack bagian 3 (termasuk bagian 3.5 tentang identitas anggota di perangkat), dan gaya visual **Kontras tegas**.

## Konvensi kode

| Awalan | Arti | Dokumen |
|---|---|---|
| BR-xxx | Aturan bisnis | Aturan_bisnis |
| FR-xxx | Kebutuhan fungsional (AC1, AC2, ...) | Spesifikasi_fungsional |
| NFR-xxx | Kebutuhan non-fungsional | Dokumen_non-fungsional |
| TS-xxx | Skenario uji | Rencana_pengujian |
| M01..M19 | Modul | PRD, Spesifikasi_fungsional, Roadmap |

Setiap FR merujuk BR; setiap TS merujuk FR, BR, atau NFR. Kunci izin (mis. `sell`, `see_cost_profit`) didefinisikan pada tabel peran di Aturan_bisnis (BR-ROL-06) dan dipakai apa adanya di API dan kode.

## Mockup visual

Mockup visual awal ("Kontras tegas") tidak ada di repositori. Wireframe dan token di UI-UX_dan_wireframe.md yang berlaku.

## Catatan revisi 2.1

Revisi ini hanya menutup celah konsistensi, tanpa mengubah tujuan produk. Perubahan utama:

- Rujukan menggantung dan nomor ganda diperbaiki (TS-STK, penomoran Tech_stack, nama berkas PRD, rujukan BR-OFF).
- Contoh yang bertentangan disatukan (1 slop = 10 bungkus = 120 batang; data uji).
- Ditambahkan kunci izin pada tabel peran dan arti "anggota berizin" (BR-ROL-06).
- Ditambahkan NFR-PRF-11 (propagasi saldo antar perangkat, 30 detik).
- Mekanik hitung dipertegas: pajak termasuk harga, harga dari margin, timbang dengan nominal, pembulatan persentase target.

## Keputusan penyelarasan (disetujui pemilik produk, 4 Desember 2026)

Keputusan berikut diambil agar dokumen tidak ambigu dan sudah disetujui pemilik produk, sehingga mengikat. Mengubahnya berarti mengubah dokumen yang disebut pada tiap butir.

1. **DP dan pesanan**: DP dicatat sebagai pembayaran metode `dp`; omzet dan stok dicatat saat pesanan selesai; status pesanan diturunkan (BR-TRX-08, FR-KSR-04).
2. **Kasbon dibayar di layar yang sama dengan belanja** tidak dihitung dua kali pada uang seharusnya laci (BR-TRX-13, Model_data bagian 14).
3. **Pajak** dianggap sudah termasuk harga: pajak = total × tarif ÷ (100% + tarif) (BR-TOK-08).
4. **Tarik dan transfer tunai** dicatat dari layar jasa tersendiri (`cash_services`) dan masuk "pendapatan lain", bukan omzet (BR-PPB-05/06, UI-UX 4.24).
5. **Anonimisasi pelanggan** untuk permintaan hapus data pribadi; riwayat keuangan tetap (BR-PLG-05).
6. **Identitas anggota** diterima server dari klien perangkat yang sudah ter-autentikasi; risiko ini diterima dan dijelaskan di Tech_stack bagian 3.5.
7. **Persentase target** dibulatkan ke bawah (BR-TGT-04).

## Keputusan tambahan dari review independen dan hal yang masih terbuka

Review independen kedua menemukan 15 kontradiksi; semuanya sudah ditutup. Keputusan tambahan berikut juga disetujui pemilik produk pada 4 Desember 2026:

- **Pesanan DP:** penjualan penyelesaian membawa ulang seluruh baris barang dengan harga yang dikunci saat pesanan dibuat; bila penyelesaian di-void, pesanan kembali `terbuka`, DP tetap tercatat, stok kembali (API bagian entitas, BR-TRX-08).
- **Catatan master** membawa `id` UUID v7 sebagai kunci idempotensi.
- **customer_ledger dan ppob_ledger** dikirim klien sebagai entitas sendiri; server hanya memvalidasi kecocokannya dengan `sale`.
- **Kunci izin API:** label `owner` diganti kunci BR-ROL-06; `restock_to_order` hanya butuh `purchase`.
- **Grid kasir:** HP 6 kotak (2×3); tablet 6 atau 8. Tombol uang cepat tetap 2rb–100rb; "25rb/30rb" di sketsa adalah saran dinamis.
- **Pajak** hanya informasi, tidak dikurangkan dari omzet/laba.
- **Belum ada kunci izin khusus** untuk rekonsiliasi QRIS, kelola pelanggan/supplier, dan "lewati hitung" serah terima; sementara memakai kunci terdekat (`see_reports_export`, `sell`, `purchase`, `see_selisih`). Tambahkan kunci baru bila perlu pemisahan lebih halus.

- Mockup visual awal belum tersedia di repositori.
- Angka kinerja (NFR-PRF) belum diukur pada perangkat nyata; ukur pada Fase 10 Roadmap.
- Tarif langganan, ketentuan pembayaran, dan teks kebijakan privasi belum ditentukan di dokumen ini.
