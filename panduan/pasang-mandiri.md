# Memasang Itungin sendiri (jalur mandiri, gratis)

Untuk kamu yang mau memasang sendiri. Butuh akun Google dan sekitar satu jam. Kalau mau dipasangkan, lihat `pasang-layanan-vixel.md`.

![Alur data Itungin: HP kasir, skrip Google, lalu Google Sheet milikmu](gambar/alur.svg)

**Siapkan dulu (semuanya gratis)**
- Akun Google, untuk Sheet dan skrip.
- Akun GitHub, untuk menyalin repo ke akunmu.
- Akun Cloudflare atau Netlify, untuk menaruh halaman web.
- Laptop atau komputer untuk mengerjakan langkahnya, dan HP kasir untuk memasang aplikasinya.

**Istilah singkat**
- **Sheet**: "Excel"-nya Google, tempat datamu disimpan.
- **Skrip (Apps Script)**: program kecil di akun Google-mu yang menerima penjualan dan menulisnya ke Sheet.
- **Deploy**: menyalakan skrip itu supaya aplikasi bisa memanggilnya. Hasilnya alamat panjang berakhiran `/exec`.
- **Hosting**: tempat gratis menaruh halaman web aplikasi supaya bisa dibuka dari HP.

**Yang perlu kamu tahu dulu**
- Data usahamu disimpan di Google Sheet milikmu sendiri. Vixel tidak bisa melihatnya.
- Ada dua bagian: **Sheet + skrip** (Bagian A sampai C) dan **halaman web** (Bagian D). Halaman web dipasang sekali per usaha, jadi bagian D sedikit teknis. Panduannya ada di `pasang-cloudflare-pages.md`.
- Google akan menampilkan layar "belum diverifikasi" saat memberi izin. Itu normal untuk skrip pribadi.

Penanda: **[Google]** dikerjakan di browser di akun Google, **[Web]** di dashboard hosting.

## A. Salin template
1. **[Google]** Buka [tautan template Itungin](https://docs.google.com/spreadsheets/d/1MTn3p5nwrZZJIlQi1U5wo79quVHFyAJCixXnEbGJJ1g/copy). Google langsung menawarkan membuat salinan (bila tidak, buka template lalu lanjut ke langkah 2).
2. **[Google]** Klik menu **File**, lalu **Buat salinan**.
3. **[Google]** Beri nama salinan, misalnya `Itungin - Warung Maju`, lalu klik **Buat salinan**.
4. **[Google]** Pastikan yang terbuka sekarang adalah salinanmu (nama di kiri atas), bukan template aslinya.

## B. Siapkan pemasangan
5. **[Google]** Muat ulang halaman Sheet salinanmu (tekan F5). Tunggu sampai ada menu **Itungin** di baris menu.
6. **[Google]** Klik menu **Itungin**, lalu **1. Siapkan pemasangan (tampilkan kode setup)**.
7. **[Google]** Saat Google minta izin, klik **Lanjutkan**, pilih akunmu, klik **Lanjutan**, klik **Buka ... (tidak aman)**, lalu **Izinkan**.
8. **[Google]** Klik menu **Itungin** > **1. Siapkan pemasangan** sekali lagi.
9. **[Google]** Catat **kode setup** (8 huruf dan angka) yang muncul. Kode ini hanya berlaku sekali.

## C. Jadikan skrip bisa dipanggil aplikasi
10. **[Google]** Klik menu **Ekstensi**, lalu **Apps Script**.
11. **[Google]** Klik tombol **Deploy** (kanan atas), lalu **Deployment baru**.
12. **[Google]** Klik roda gigi di samping **Pilih jenis**, lalu pilih **Aplikasi web**.
13. **[Google]** Pada **Jalankan sebagai** pilih **Saya**. Pada **Siapa yang memiliki akses** pilih **Siapa saja**.
14. **[Google]** Klik **Deploy**, lalu salin **URL aplikasi web** (berakhiran `/exec`). Simpan, dipakai di Bagian D.

> **Link Sheet tidak perlu dimasukkan ke aplikasi.** Skrip ini tinggal di dalam Sheet-mu, jadi otomatis tahu Sheet mana yang dipakai. Alamat `/exec` di atas adalah satu-satunya hubungan yang kamu isi ke aplikasi (variabel `VITE_API_URL` di Bagian D).

## D. Pasang halaman web
15. **[Web]** Ikuti `pasang-cloudflare-pages.md`. Isi variabel `VITE_API_URL` dengan URL dari langkah 14, dan `VITE_NAMA_APLIKASI` dengan nama usahamu (boleh dikosongkan).
16. **[Web]** Setelah selesai, kamu mendapat alamat seperti `https://namamu.pages.dev`. Buka alamat itu di browser.

## E. Isi data usahamu
17. Alamat web tadi otomatis mengarah ke halaman **Setup**. Kalau tidak, tambahkan `/setup` di belakang alamatnya.
18. Isi **kode setup** (dari langkah 9), **nama usaha**, **jenis usaha** (Toko, Warkop, atau Mulai kosong), **email** (untuk laporan harian), **PIN pemilik**, dan **PIN kasir** (masing-masing 6 angka, tidak semua sama, tidak berurutan, dan beda satu sama lain).
19. Klik **Selesai pasang**. Kamu langsung masuk sebagai Pemilik.
20. Catat kedua PIN di tempat aman. PIN tidak bisa dilihat lagi.

## F. Pasang di HP
21. Buka alamat web di HP kasir. Di Android pilih **Pasang ke layar utama**. Di iPhone buka di Safari, ketuk **Bagikan**, lalu **Tambahkan ke Layar Utama**.
22. Masuk memakai nama dan PIN. Mulai dari menu **Shift** untuk membuka shift.

## Setelah terpasang
- Buka **Pengaturan**: isi email, cek jam laporan, unggah QRIS, tambah kasir.
- Versi tampil di **Pengaturan** (bagian bawah) dan di menu **Itungin > Tentang**.
- Laporan harian dan peringatan stok dikirim ke emailmu otomatis. Cadangan mingguan masuk ke folder `Cadangan Itungin` di Google Drive-mu.

## Kalau macet
- **Menu Itungin tidak muncul**: muat ulang Sheet (F5), tunggu beberapa detik.
- **Setup bilang kode salah atau tidak tersedia**: ulangi langkah 8 dan 9 untuk kode baru. Kode lama otomatis tidak berlaku.
- **Aplikasi bilang tidak bisa menghubungi server**: periksa `VITE_API_URL` (harus berakhiran `/exec`) dan pengaturan akses **Siapa saja** di langkah 13.
- **Lupa PIN pemilik**: lihat bagian "Lupa PIN" di `perbarui-klien-lama.md`.
