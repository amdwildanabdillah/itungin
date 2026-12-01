/**
 * Pintu masuk web app.
 * Kontrak: POST teks JSON {aksi, token, data}; jawaban selalu {ok, data, galat}.
 * Semua aksi selain `masuk` wajib membawa token valid dan peran yang sesuai (dicek di sini, di server).
 */

// Peran yang boleh memanggil tiap aksi (04-teknis.md §4). `null` = tanpa token.
var AKSI_PERAN = {
  masuk: null,
  daftarPengguna: null,
  setupAwal: null,
  masukDemo: null,
  resetDemo: ['pemilik'],
  daftarKasir: ['pemilik'],
  bukaShift: ['kasir', 'pemilik'],
  shiftSaya: ['kasir', 'pemilik'],
  tutupShift: ['kasir', 'pemilik'],
  daftarShift: ['pemilik'],
  simpanKasir: ['pemilik'],
  resetPinKasir: ['pemilik'],
  ambilQris: ['kasir', 'pemilik'],
  simpanQris: ['pemilik'],
  hapusQris: ['pemilik'],
  ambilBarang: ['kasir', 'pemilik'],
  simpanBarang: ['pemilik'],
  buatTransaksi: ['kasir', 'pemilik'],
  batalkanTransaksi: ['pemilik'],
  daftarTransaksi: ['kasir', 'pemilik'],
  barangMasuk: ['pemilik'],
  impor: ['pemilik'],
  kaitkanKode: ['kasir', 'pemilik'],
  lepasKode: ['pemilik'],
  buatKode: ['pemilik'],
  riwayatBarangMasuk: ['pemilik'],
  koreksiStok: ['pemilik'],
  dashboard: ['pemilik'],
  ambilPengaturan: ['pemilik'],
  simpanPengaturan: ['pemilik'],
  cadangkan: ['pemilik'],
  uji: ['pemilik']
};

// Pengendali aksi yang sudah ada. Sisanya dibuat di milestone masing-masing.
var PENGENDALI = {
  masuk: function (data) { return masuk_(data); },
  daftarPengguna: function () { return daftarPengguna_(); },
  setupAwal: function (data) { return setupAwal_(data); },
  masukDemo: function (data) { return masukDemo_(data); },
  resetDemo: function (data, peran) { return resetDemoAksi_(data, peran); },
  daftarKasir: function () { return daftarKasir_(); },
  bukaShift: function (data, peran, sesi) { return bukaShift_(data, peran, sesi); },
  shiftSaya: function (data, peran, sesi) { return shiftSaya_(data, peran, sesi); },
  tutupShift: function (data, peran, sesi) { return tutupShift_(data, peran, sesi); },
  daftarShift: function (data) { return daftarShift_(data); },
  simpanKasir: function (data, peran) { return simpanKasir_(data, peran); },
  resetPinKasir: function (data, peran) { return resetPinKasir_(data, peran); },
  ambilQris: function () { return ambilQris_(); },
  simpanQris: function (data, peran) { return simpanQris_(data, peran); },
  hapusQris: function (data, peran) { return hapusQris_(data, peran); },
  ambilBarang: function (data, peran) { return ambilBarang_(data, peran); },
  simpanBarang: function (data, peran) { return simpanBarang_(data, peran); },
  buatTransaksi: function (data, peran, sesi) { return buatTransaksi_(data, peran, sesi); },
  batalkanTransaksi: function (data, peran) { return batalkanTransaksi_(data, peran); },
  daftarTransaksi: function (data, peran, sesi) { return daftarTransaksi_(data, peran, sesi); },
  barangMasuk: function (data, peran) { return barangMasuk_(data, peran); },
  impor: function (data, peran) { return impor_(data, peran); },
  kaitkanKode: function (data, peran) { return kaitkanKode_(data, peran); },
  lepasKode: function (data, peran) { return lepasKode_(data, peran); },
  buatKode: function (data, peran) { return buatKode_(data, peran); },
  riwayatBarangMasuk: function () { return riwayatBarangMasuk_(); },
  koreksiStok: function (data, peran) { return koreksiStok_(data, peran); },
  ambilPengaturan: function () { return ambilPengaturan_aksi_(); },
  simpanPengaturan: function (data, peran) { return simpanPengaturan_(data, peran); },
  cadangkan: function (data, peran) { return cadangkan_(data, peran); },
  dashboard: function (data) { return dashboard_(data); },
  uji: function (data, peran) { return uji_(data, peran); }
};

function doGet() {
  return jawab_({ ok: true, data: { pesan: 'Itungin hidup' }, galat: null });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var aksi = body && body.aksi;
    var data = (body && typeof body.data === 'object' && body.data) || {};

    if (typeof aksi !== 'string' || !AKSI_PERAN.hasOwnProperty(aksi)) {
      // Aksi apa pun yang bukan `masuk` tanpa token yang sah harus ditolak sebelum diberi tahu ia tidak ada.
      if (!sesiDariToken_(body && body.token)) {
        return jawab_({ ok: false, data: null, galat: 'Tidak berhak' });
      }
      return jawab_({ ok: false, data: null, galat: 'Aksi tidak dikenal' });
    }

    var peran = null;
    var sesi = null;
    if (AKSI_PERAN[aksi] !== null) {
      sesi = wajibPeran_(body.token, AKSI_PERAN[aksi]);
      peran = sesi.peran;
    }

    // Mode demo: penulisan dibatasi per jam untuk seluruh demo (melindungi kuota akun Google). Pembacaan tidak dibatasi.
    if (AKSI_TULIS.hasOwnProperty(aksi) && demoAktif_() && !bolehTulisDemo_()) {
      return jawab_(galat_('Batas demo tercapai (' + batasTulisDemo_() + ' perubahan per jam). Coba lagi nanti.', { kode: 'batasDemo' }));
    }

    var fn = PENGENDALI[aksi];
    if (!fn) {
      return jawab_({ ok: false, data: null, galat: 'Belum tersedia' });
    }
    return jawab_(fn(data, peran, sesi));
  } catch (err) {
    // Jangan menyertakan isi permintaan (bisa memuat PIN atau token) di pesan galat atau log.
    if (err && err.kode === 'AUTH') {
      return jawab_({ ok: false, data: null, galat: 'Tidak berhak' });
    }
    return jawab_({ ok: false, data: null, galat: 'Galat server' });
  }
}

function jawab_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function galat_(pesan, data) {
  return { ok: false, data: data || null, galat: pesan };
}

function sukses_(data) {
  return { ok: true, data: data, galat: null };
}
