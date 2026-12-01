# Memperbarui Itungin yang sudah terpasang

**Penting:** salinan skrip hasil "Buat salinan" **tidak ikut terbarui** saat Vixel merilis versi baru. Itu batasan Google, bukan bug. Pembaruan dilakukan manual dengan langkah di bawah. Aplikasi hanya memberi tahu lewat peringatan di **Pengaturan** bila versi skrip lebih lama dari versi aplikasi.

## 1. Cek versi
- Aplikasi: **Pengaturan**, bagian bawah: `Aplikasi v... · Skrip v...`. Bila berbeda, muncul peringatan kuning.
- Sheet: menu **Itungin > Tentang (versi)**, atau tab **Pengaturan** baris `versi_skrip`.

## 2. Siapkan (lakukan selalu)
1. Buat cadangan: di aplikasi **Pengaturan > Cadangkan sekarang**. Tunggu pesan sukses.
2. Unduh berkas rilis versi baru: `Itungin-skrip.gs` (satu berkas berisi seluruh skrip) dan `appsscript.json`, dari halaman rilis.

## 3a. Pembaruan skrip: jalur mandiri (tempel)
1. Di Sheet, **Ekstensi > Apps Script**.
2. Di daftar berkas, klik `Kode.gs`, tekan Ctrl+A, hapus isinya, lalu tempel seluruh isi `Itungin-skrip.gs`.
3. Hapus berkas `.gs` lain yang ada di daftar (klik titik tiga di samping nama berkas, **Hapus**). Isinya sudah termasuk di `Kode.gs` yang baru. Jangan hapus `appsscript.json`.
4. Klik **Simpan**. Di kotak pilih fungsi pilih **setup** lalu **Jalankan** (aman diulang: hanya menambah kolom atau tab yang baru, tidak mengubah datamu).
5. **Deploy > Kelola deployment**, klik ikon pensil di deployment yang ada, ubah **Versi** menjadi **Versi baru**, lalu **Deploy**. **Jangan membuat deployment baru** supaya alamat `/exec` tidak berubah.

## 3b. Pembaruan skrip: jalur layanan Vixel (clasp)
1. Di folder rilis versi baru: `clasp push` dengan `.clasp.json` klien.
2. Jalankan `setup` di editor, lalu langkah 5 di atas (deployment yang sama, versi baru).

## 4. Perbarui halaman web
- Terapkan ulang web dari rilis baru (di Cloudflare Pages: sinkronkan repo lalu tunggu build selesai). `VITE_API_URL` tidak berubah.
- Di HP kasir, aplikasi menampilkan spanduk **Versi baru tersedia**. Ketuk **Muat ulang** saat tidak sedang melayani pembeli.

## 5. Periksa
- **Pengaturan** menampilkan versi aplikasi dan skrip yang sama.
- Buka **Riwayat** dan **Dashboard**: angkanya sama seperti sebelum pembaruan.
- Lakukan satu penjualan percobaan lalu batalkan (lihat stok kembali).

## Keterbatasan (baca ini)
- Pembaruan **manual** dan tidak otomatis. Tidak ada pemberitahuan selain peringatan versi di Pengaturan.
- Jika versi skrip dan aplikasi terlalu jauh berbeda, sebagian layar bisa gagal sampai skrip diperbarui.
- Perubahan struktur Sheet ditangani oleh `setup` (menambah kolom atau tab). Struktur lama tidak pernah dihapus.
- Folder Drive yang sudah dibuat (cadangan, QRIS) tetap dipakai walau namanya masih "Kasir Pintar" (versi lama). Namanya boleh diubah manual; skrip memakainya lewat ID.
- Untuk kembali ke versi lama: **Deploy > Kelola deployment**, pilih versi sebelumnya; web lewat rollback di hosting. Data tidak terpengaruh.

## Lupa PIN pemilik
Di Apps Script, jalankan fungsi `aturUlangPinPemilik` setelah mengisi Properti Skrip `PIN_BARU_PEMILIK` (lihat komentar di fungsi itu). PIN kasir diatur ulang pemilik di **Pengaturan > Kasir**.
