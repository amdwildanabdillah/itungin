# Layanan pasang oleh Vixel (clasp)

Untuk Vixel Creative saat memasangkan Itungin ke akun Google klien. Target: selesai kurang dari 1 jam, dengan klien hadir untuk mengisi PIN sendiri.

## Sebelum mulai
- Node.js LTS (22 ke atas) dan clasp (`npm install -g @google/clasp`), lalu `clasp login` dengan akun yang diberi akses klien.
- Salinan kode rilis (repo publik atau folder hasil `npm run rilis`) di versi yang akan dipasang. Catat nomor versinya.
- Klien sudah membuat **Google Sheet kosong** di akunnya sendiri, dan menambahkan akun Vixel sebagai **Editor** (akses ini dicabut di langkah akhir).

## Langkah
1. Buka Sheet klien, **Ekstensi > Apps Script**, lalu **Setelan proyek**, salin **ID Skrip**.
2. Di komputer, di folder `apps-script` dari rilis: salin `.clasp.json.example` menjadi `.clasp.json`, isi `scriptId` dengan ID tadi (berkas ini jangan pernah masuk repo).
3. `clasp push` (jawab `y` bila menimpa `appsscript.json`). Muat ulang Sheet; menu **Itungin** muncul.
4. Di editor skrip, jalankan fungsi `setup` dan beri izin (layar "belum diverifikasi": Lanjutan > Buka > Izinkan). Menu **Itungin > 1. Siapkan pemasangan** menampilkan **kode setup**.
5. **Deploy > Deployment baru > Aplikasi web**: Jalankan sebagai **Saya** (akun klien), akses **Siapa saja**. Salin URL `/exec`.
6. Terapkan web ke Cloudflare Pages sesuai `pasang-cloudflare-pages.md`, dengan `VITE_API_URL` = URL `/exec` klien (dan `VITE_NAMA_APLIKASI` bila perlu). Domain: subdomain Vixel atau domain klien.
7. Bersama klien, buka `alamat-web/setup`. Klien sendiri yang mengetik PIN pemilik dan PIN kasir (jangan dicatat oleh Vixel).
8. Uji singkat bersama klien: buka shift, satu penjualan tunai, satu penjualan QRIS (bila sudah ada QRIS), tutup shift, lalu lihat Riwayat dan Dashboard.
9. Pasang ke layar utama di HP kasir. Ajarkan: mode offline (penjualan terkirim sendiri saat sinyal kembali), tutup shift, dan cara membaca laporan email.

## Serah terima
- [ ] Email laporan diisi dan benar (kirim contoh lewat **Pengaturan**).
- [ ] QRIS diunggah (bila dipakai) dan dites lewat satu transaksi.
- [ ] Cadangan pertama dibuat (**Pengaturan > Cadangkan sekarang**) dan muncul di Drive klien.
- [ ] Vixel dicabut dari **Bagikan** Sheet klien. Klien tetap pemilik penuh.
- [ ] Catat di daftar internal Vixel: nama klien, **versi skrip**, alamat web, tanggal pasang. (Jangan catat PIN atau URL `/exec` di tempat yang bisa dibaca orang lain.)
- [ ] Beri klien panduan `perbarui-klien-lama.md` dan jelaskan bahwa pembaruan tidak otomatis.

## Biaya waktu dan batas
Google membatasi Apps Script per akun (lihat dokumentasi kuota Google sebelum menjanjikan angka). Performa teruji sampai sekitar 12.000 transaksi per Sheet; untuk usaha yang lebih ramai, rencanakan arsip tahunan.
