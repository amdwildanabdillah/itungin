# Memasang web ke Cloudflare Pages

Untuk satu penerapan (satu klien atau satu demo). Web ini situs statis: Pages hanya membangun `web/` dan menyajikan hasilnya.
Backend (Apps Script) dan Sheet **tidak** ikut dipasang di sini; alamat `/exec`-nya dimasukkan sebagai variabel.

## Sebelum mulai
- Repo sudah ada di GitHub (disarankan **private**), cabang produksi `main`.
- Apps Script sudah di-deploy sebagai web app, dan kamu punya alamat berakhiran `/exec`.
- Alamat `/exec` **bukan rahasia yang bisa disembunyikan**: ia tertanam di JavaScript web dan terlihat siapa pun yang membuka DevTools. Pagarnya adalah PIN dan token di server, bukan alamat itu. Jangan taruh PIN, token, atau kunci apa pun di variabel `VITE_*`.

## Langkah
1. Masuk ke dashboard Cloudflare, buka **Workers & Pages**, lalu **Create application**. Pilih jalur **Pages** dan **Connect to Git**. (Bila tampilan menawarkan Workers lebih dulu, cari tautan kecil untuk Pages.)
2. **Layar izin GitHub akan muncul**: pilih akun GitHub-mu, lalu beri akses **hanya ke repo ini** (Only select repositories). Izin ini kamu setujui sendiri.
3. Pilih repo, lalu **Begin setup**. Isi:

   | Kolom | Isi |
   |---|---|
   | Project name | bebas, misalnya `kasir-pintar-demo` (jadi `nama.pages.dev`) |
   | Production branch | `main` |
   | Framework preset | None (atau Vite; isian di bawah tetap diisi manual) |
   | Root directory (advanced) | `web` |
   | Build command | `npm run build` |
   | Build output directory | `dist` |

4. Buka **Environment variables (advanced)** dan tambahkan:

   | Nama | Nilai | Catatan |
   |---|---|---|
   | `VITE_API_URL` | alamat `/exec` milik klien | wajib |
   | `NODE_VERSION` | `22` | Vite 8 butuh Node 20.19 ke atas atau 22.12 ke atas |
   | `VITE_NAMA_APLIKASI` | nama usaha (opsional) | |
   | `VITE_MODE_DEMO` | `true` hanya untuk penerapan demo (opsional) | |

   Isi variabel yang sama untuk **Production** dan **Preview**. Bila Preview dikosongkan, build cabang lain gagal dengan pesan jelas dari `periksa-dist`.
5. Klik **Save and Deploy**. Build pertama memakan sekitar satu sampai dua menit. Log harus berakhir dengan baris `[periksa-dist] OK`.
6. Setelah selesai, buka alamat `https://<nama>.pages.dev`.

## Mengecek hasilnya
- Buka `https://<nama>.pages.dev/riwayat` **langsung** (tempel di tab baru). Yang benar: halaman Masuk muncul (karena belum login), bukan halaman 404.
- Login dengan PIN. Kasir dan pemilik harus bisa membuka halaman sesuai perannya.
- Buka halaman Barang atau Dashboard dan muat ulang (F5): tetap terbuka.

## Bila ada masalah
- **Build gagal dengan `GAGAL: VITE_API_URL kosong`**: variabel belum diisi, atau hanya diisi untuk Production padahal build ini cabang Preview.
- **Build gagal dengan `GAGAL: dist/404.html ada`**: ada berkas `404.html` di `web/public`. Hapus. Berkas itu mematikan mode SPA Pages, dan semua rute dalam seperti `/riwayat` jadi 404.
- **`vite requires Node`** atau galat sintaks aneh: `NODE_VERSION` belum diisi atau terlalu rendah.
- **Halaman terbuka tetapi login selalu "Tidak ada koneksi"**: `VITE_API_URL` salah salin. Variabel `VITE_*` ditanam saat build, jadi setelah mengubahnya jalankan **Retry deployment** atau dorong commit baru.
- **Mengganti alamat `/exec`** (misalnya deployment Apps Script baru): ubah `VITE_API_URL`, lalu deploy ulang.

## Satu penerapan per klien
Ulangi langkah di atas dengan **project** Pages terpisah dan `VITE_API_URL` klien itu. Jangan berbagi satu project untuk beberapa klien.
