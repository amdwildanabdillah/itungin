# Memasang web ke Netlify

Alternatif dari Cloudflare Pages (`pasang-cloudflare-pages.md`). Untuk satu penerapan (satu usaha). Netlify hanya membangun halaman web; skrip dan Sheet tidak ikut dipasang di sini.

## Sebelum mulai
- Repo ini sudah di-fork ke akun GitHub-mu.
- Skrip sudah di-deploy sebagai web app dan kamu punya URL berakhiran `/exec`. URL ini tertanam di web dan bukan rahasia; pagarnya adalah PIN dan token di server.

## Langkah
1. Masuk ke Netlify, klik **Add new site > Import an existing project**, pilih GitHub, lalu repo-mu.
2. Isi:

   | Kolom | Isi |
   |---|---|
   | Base directory | `web` |
   | Build command | `npm run build` |
   | Publish directory | `web/dist` |

3. Buka **Site configuration > Environment variables** dan tambahkan:

   | Nama | Nilai |
   |---|---|
   | `VITE_API_URL` | URL `/exec` milikmu (wajib) |
   | `VITE_NAMA_APLIKASI` | nama usaha (boleh dikosongkan) |
   | `NODE_VERSION` | `22` |

4. Klik **Deploy**. Berkas `web/netlify.toml` di repo sudah mengatur pengalihan halaman (supaya alamat seperti `/riwayat` tetap terbuka saat dimuat ulang).
5. Buka alamat situs yang diberikan Netlify. Kamu diarahkan ke halaman **Setup** (lihat `pasang-mandiri.md`, Bagian E).

## Memperbarui
Sinkronkan fork-mu dengan repo asli; Netlify membangun ulang otomatis. `VITE_API_URL` tidak berubah.
