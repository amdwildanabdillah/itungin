# Sheet template Itungin

Template adalah **Google Sheet** yang dibagikan ke pemilik usaha lewat tautan "Make a copy". Sheet itu tidak bisa disimpan di repo; berkas ini mencatat cara membuat dan memeliharanya (untuk Vixel).

## Isi template yang benar
- Tab sesuai skema (dibuat oleh `setup`), **tanpa data**: tanpa barang, tanpa transaksi, tanpa kasir.
- Tab `Pengaturan`: `hash_pin_pemilik` dan `hash_pin_kasir` **kosong**, `mode_demo` = `false`, `versi_skrip` terisi.
- Skrip terikat berisi seluruh berkas dari rilis (menu **Itungin** muncul saat Sheet dibuka).
- Tanpa Properti Skrip rahasia: hapus `KODE_SETUP`, `PIN_AWAL_*`, `MODE_UJI`, `BATAS_DEMO_PER_JAM`, `JAM_RESET_DEMO`.
- Nama berkas: `Itungin vX.Y.Z (template)`. Pembagian: **Siapa pun yang punya tautan: Pelihat** (agar "Make a copy" muncul).

## Membuat atau memperbarui template
1. Buat Sheet kosong baru (atau buka template lama dan kosongkan semua tab kecuali satu tab kosong).
2. Dorong skrip rilis ke proyek skripnya (`clasp push`, atau tempel `Itungin-skrip.gs`).
3. Di editor skrip jalankan `setup` (tanpa PIN awal). Hasilnya: tab dan tab Pengaturan dengan `versi_skrip`.
4. Hapus Properti Skrip `KODE_SETUP` yang dibuat oleh langkah 3.
5. Periksa daftar "Isi template yang benar" di atas.
6. Ubah nama berkas dan simpan tautan "Make a copy" (ganti `/edit` pada URL menjadi `/copy`) ke halaman rilis.

## Versi
Nomor versi harus sama di tiga tempat: `web/package.json`, `VERSI_SKRIP` di `apps-script/src/Setup.gs`, dan nama template. `npm run rilis` menolak membuat rilis bila dua yang pertama berbeda.

## Rilis
`cd web && npm run rilis` membuat salinan bersih untuk repo publik di `rilis/itungin-<versi>/` (lihat `docs/04-teknis.md`, bagian Rilis), lengkap dengan `lampiran/Itungin-skrip.gs` untuk pembaruan klien lama.
