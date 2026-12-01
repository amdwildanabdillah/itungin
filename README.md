<p align="center">
  <img src="panduan/gambar/banner.png" alt="Itungin: kasir dan stok, beres di Google Sheet-mu" width="100%">
</p>

# Itungin

![Lisensi MIT](https://img.shields.io/badge/lisensi-MIT-2f5bff?style=flat-square)
![Data di Google Sheets](https://img.shields.io/badge/data-Google%20Sheets-34a853?style=flat-square)
![Bisa dipasang di HP (PWA)](https://img.shields.io/badge/aplikasi-PWA-5a0fc8?style=flat-square)
![Tanpa langganan server](https://img.shields.io/badge/langganan%20server-tidak%20perlu-c6ff3d?style=flat-square&labelColor=070a12)

**Itungin** adalah aplikasi kasir dan stok untuk toko, warung, dan warkop. Dipakai di HP seperti aplikasi biasa, dan semua catatannya tersimpan di **Google Sheet milikmu sendiri**, bukan di server orang lain.

Artinya: tidak ada biaya langganan, datamu tidak tertahan di aplikasi, dan kamu bisa membuka catatan penjualan kapan saja seperti membuka file Excel.

Dibuat oleh [Vixel Creative](https://vixelcreative.codes). Gratis dan terbuka (lisensi MIT).

**[Coba demo](https://app.itungin.vixelcreative.codes)** · **[Situs Itungin](https://itungin.vixelcreative.codes)** · **[Cara pasang](#cara-pasang-sendiri-gratis-sekitar-satu-jam)** · **[Mau dipasangkan?](#mau-dipasangkan)**

<table>
  <tr>
    <td width="26%" valign="top"><img src="panduan/gambar/kasir.png" alt="Layar Kasir di HP: daftar barang, keranjang, dan tombol Bayar"></td>
    <td width="74%" valign="top"><img src="panduan/gambar/dashboard.png" alt="Dashboard: omzet hari ini, untung, transaksi, dan pembayaran per kasir"></td>
  </tr>
  <tr>
    <td align="center"><sub>Kasir di HP</sub></td>
    <td align="center"><sub>Dashboard di komputer</sub></td>
  </tr>
</table>

## Coba dulu
Belum yakin? Buka **[demo Itungin](https://app.itungin.vixelcreative.codes)**, pilih **Coba sebagai Toko** atau **Coba sebagai Warkop**. Tidak perlu daftar dan tidak perlu PIN. Datanya contoh dan direset tiap malam, jadi bebas dicoba.

## Cocok untuk siapa?
- Pemilik toko, warung, atau warkop yang masih mencatat di buku atau di kepala.
- Usaha dengan satu sampai beberapa kasir yang ingin tahu **untung hari ini** dan **stok yang menipis** tanpa repot.
- Siapa pun yang tidak mau bayar langganan bulanan dan ingin datanya tetap di tangan sendiri.

Yang perlu kamu tahu sebelum memilih (kami jujur soal ini):
- **QRIS belum otomatis terverifikasi.** Itungin menampilkan QRIS tokomu, lalu kasir menekan tombol setelah melihat uang masuk di aplikasi pembayarannya. Pembayaran QRIS butuh sinyal; penjualan tunai tidak.
- **Teruji sampai sekitar 12.000 transaksi per Sheet.** Untuk usaha yang lebih ramai, sebaiknya arsipkan tiap tahun.
- Pemasangan mandiri memerlukan ketelitian mengikuti langkah, tapi tidak perlu bisa pemrograman. Kalau ragu, ada [layanan pasang](#mau-dipasangkan).

## Fitur utama
| | |
|---|---|
| **Kasir cepat** | Tunai (kembalian dihitung otomatis) dan QRIS statis. Tetap bisa jualan saat sinyal putus; penjualan terkirim sendiri begitu tersambung lagi. |
| **Banyak kasir** | Tiap kasir punya nama dan PIN sendiri. Buka dan tutup shift dengan hitungan selisih uang di laci. |
| **Stok** | Stok berkurang otomatis saat jualan. Ada catatan barang masuk, dan peringatan stok menipis lewat email. |
| **Riwayat dan pembatalan** | Transaksi tidak pernah dihapus, hanya diberi status batal (stok kembali). Semua perubahan berjejak. |
| **Dashboard dan laporan** | Omzet, untung, barang terlaris, jam ramai. Laporan harian ke email, cadangan mingguan ke Google Drive. |
| **Pasang sendiri** | Layar Setup dengan data contoh untuk toko atau warkop, jadi bisa langsung dicoba. |

## Bagaimana cara kerjanya?
<p align="center">
  <img src="panduan/gambar/alur.svg" alt="HP kasir mengirim penjualan lewat skrip Google ke Google Sheet milikmu. Dari Sheet, laporan harian dikirim ke email dan cadangan mingguan ke Google Drive." width="100%">
</p>

Aplikasi di HP kasir bicara dengan sebuah skrip kecil di akun Google-mu, dan skrip itulah yang menulis ke Sheet-mu. Tidak ada server Vixel di tengah, jadi kami tidak bisa melihat datamu bila kamu memasang sendiri.

> **Di mana link Sheet-nya dimasukkan?** Tidak ada kolomnya, dan memang tidak perlu. Skrip itu ikut tersalin ke dalam Sheet-mu, jadi dia sudah tahu Sheet mana yang harus ditulisi. Yang kamu isi ke aplikasi hanya **alamat skrip** (berakhiran `/exec`) di `VITE_API_URL` saat pemasangan.

## Cara pasang sendiri (gratis, sekitar satu jam)

### Sebelum mulai, siapkan ini
- [ ] **Akun Google** (Gmail biasa tidak masalah). Data usahamu akan hidup di sini.
- [ ] **Akun GitHub** (gratis), untuk menyalin repo ini ke akunmu.
- [ ] **Akun Cloudflare atau Netlify** (gratis), tempat halaman web aplikasinya "ditaruh" supaya bisa dibuka dari HP.
- [ ] **Laptop atau komputer** untuk mengerjakan langkahnya, dan **HP kasir** untuk memasang aplikasinya.
- [ ] Waktu sekitar **satu jam** tanpa terburu-buru.

Panduan lengkap dengan penjelasan setiap klik ada di **[`panduan/pasang-mandiri.md`](panduan/pasang-mandiri.md)**. Di bawah ini versi ringkasnya.

### Langkah ringkas
1. **Salin Sheet template.** Buka [tautan template](https://docs.google.com/spreadsheets/d/1MTn3p5nwrZZJIlQi1U5wo79quVHFyAJCixXnEbGJJ1g/copy), lalu klik **Buat salinan**. Kamu sekarang punya Sheet sendiri.
2. **Jalankan setup.** Di Sheet salinanmu, muat ulang halaman, lalu klik menu **Itungin** > **1. Siapkan pemasangan**. Saat Google meminta izin, layar "belum diverifikasi" itu normal untuk skrip pribadi: klik *Lanjutan > Buka > Izinkan*. Catat **kode setup** yang muncul.
3. **Aktifkan skrip.** Menu **Ekstensi > Apps Script > Deploy > Deployment baru > Aplikasi web**. Pilih jalankan sebagai **Saya** dan akses **Siapa saja**. Salin **URL aplikasi web** yang berakhiran `/exec`.
4. **Pasang halaman web.** Salin (*fork*) repo ini ke akun GitHub-mu, lalu hubungkan ke hosting:
   - **Cloudflare Pages**: root directory `web`, build command `npm run build`, output `dist`. Panduan: [`panduan/pasang-cloudflare-pages.md`](panduan/pasang-cloudflare-pages.md).
   - **Netlify**: base directory `web`, build command `npm run build`, publish directory `web/dist`. Panduan: [`panduan/pasang-netlify.md`](panduan/pasang-netlify.md).
   - Di kedua hosting, tambahkan variabel lingkungan **`VITE_API_URL`** (isinya URL `/exec` dari langkah 3) dan **`NODE_VERSION`** = `22`.
5. **Buka layar Setup.** Buka alamat web barumu. Kamu diarahkan ke halaman **Setup**: isi kode setup, nama usaha, jenis usaha (Toko, Warkop, atau Mulai kosong), email, **PIN pemilik**, dan **PIN kasir** (6 angka; jangan semua sama atau berurutan). Klik **Selesai pasang**, dan catat kedua PIN di tempat aman.
6. **Pasang di HP kasir.** Buka alamat web di HP, lalu pilih **Pasang ke layar utama** (di iPhone: Safari > Bagikan > Tambahkan ke Layar Utama).

Selesai. Buka **Shift** untuk mulai jualan.

### Istilah yang mungkin asing
<details>
<summary>Klik untuk membuka penjelasan singkat</summary>

- **Google Sheet**: "Excel"-nya Google. Di sinilah semua catatan penjualan dan stokmu disimpan.
- **Apps Script (skrip)**: program kecil yang berjalan di dalam akun Google-mu. Tugasnya menerima penjualan dari aplikasi dan menuliskannya ke Sheet.
- **Deploy**: "menyalakan" skrip itu supaya aplikasi bisa mengirim data ke sana. Hasilnya sebuah alamat panjang berakhiran `/exec`.
- **Hosting (Cloudflare Pages atau Netlify)**: tempat gratis untuk menaruh halaman web aplikasi supaya bisa dibuka dari mana saja.
- **Fork**: menyalin repo ini ke akun GitHub-mu sendiri, supaya kamu bisa memakainya tanpa mengubah yang asli.
- **Variabel lingkungan (`VITE_API_URL`)**: kolom isian di hosting untuk memberi tahu aplikasi di mana skripnya berada.
- **PWA**: aplikasi web yang bisa dipasang di layar utama HP dan terasa seperti aplikasi biasa.
- **Kode setup**: kode sekali pakai dari Sheet-mu, tanda bahwa kamulah pemilik Sheet itu saat mengisi layar Setup.

</details>

### Kalau macet
- **Menu Itungin tidak muncul di Sheet**: muat ulang halaman (F5) dan tunggu beberapa detik.
- **Setup bilang kode salah**: jalankan lagi **Itungin > 1. Siapkan pemasangan** untuk kode baru. Kode lama otomatis tidak berlaku.
- **Aplikasi bilang tidak bisa menghubungi server**: periksa `VITE_API_URL` (harus berakhiran `/exec`) dan pengaturan akses **Siapa saja** di langkah 3.
- **Lupa PIN pemilik**: lihat bagian "Lupa PIN" di [`panduan/perbarui-klien-lama.md`](panduan/perbarui-klien-lama.md).

Masih buntu? Tulis ke **support@vixelcreative.codes** atau buka [Issues](../../issues) di repo ini. Sebutkan langkah mana yang macet dan apa yang tampil di layar (tanpa menyertakan PIN).

## Cara memperbarui versi
Salinan skrip di Sheet **tidak otomatis terbarui**. Ringkasnya: cadangkan dulu, tempel isi `Itungin-skrip.gs` versi baru ke `Kode.gs` di editor skrip (hapus berkas `.gs` lain), jalankan `setup`, lalu **Deploy > Kelola deployment > Versi baru** pada deployment yang sama (alamat `/exec` tidak berubah). Terapkan ulang web dari repo. Langkah lengkap dan keterbatasannya: [`panduan/perbarui-klien-lama.md`](panduan/perbarui-klien-lama.md). Nomor versi tampil di **Pengaturan** dan di menu **Itungin > Tentang**.

## Mau dipasangkan?
Tidak punya waktu atau kurang nyaman dengan langkah di atas? Vixel Creative menyediakan **layanan pasang**: kami memasang di akun Google-mu dan mengajari kasirnya sampai bisa. Datamu tetap milikmu sepenuhnya. Hubungi kami lewat [situs Itungin](https://itungin.vixelcreative.codes/#pilihan) atau **support@vixelcreative.codes**. Cara kerja layanan: [`panduan/pasang-layanan-vixel.md`](panduan/pasang-layanan-vixel.md).

## Untuk pengembang
- `web/`: aplikasi web (Vue 3, Vite, Tailwind, PWA). `npm install`, lalu `npm run dev`, `npm run build`, `npm run test`.
- `apps-script/src/`: skrip Google Apps Script (dikelola dengan [clasp](https://github.com/google/clasp)).
- `template/`: cara membuat dan memelihara Sheet template.
- `panduan/`: panduan pemasangan, termasuk gambar di `panduan/gambar/`.

Saran dan perbaikan disambut lewat Issues atau Pull Request. Mohon jangan menyertakan PIN, alamat `/exec` milikmu, atau data pelanggan di sana.

## Lisensi
MIT. Lihat [`LICENSE`](LICENSE). Hak cipta (c) 2026 Vixel Creative.
