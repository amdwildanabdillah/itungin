/** Aksi ambilPengaturan dan simpanPengaturan (pemilik). Hanya kunci yang diizinkan; hash PIN dan garam tidak pernah keluar. */

var PENGATURAN_DIBACA = ['nama_usaha', 'email_pemilik', 'jam_laporan', 'terakhir_laporan', 'terakhir_cadangan', 'qris_diperbarui', 'versi_skrip'];

function bentukPengaturan_(p) {
  var o = {};
  PENGATURAN_DIBACA.forEach(function (k) { o[k] = String(p[k] === undefined ? '' : p[k]); });
  if (!RE_JAM.test(o.jam_laporan)) o.jam_laporan = JAM_LAPORAN_BAWAAN;
  o.versi_skrip = VERSI_SKRIP; // versi kode yang sedang berjalan (bukan yang tertulis di Sheet)
  return o;
}

function ambilPengaturan_aksi_() {
  return sukses_({ pengaturan: bentukPengaturan_(ambilPengaturan_()) });
}

/** data = {nama_usaha?, email_pemilik?, jam_laporan?}. Hanya kunci yang dikirim yang diubah. */
function simpanPengaturan_(data, peran) {
  var baru = {};
  if (data.nama_usaha !== undefined) {
    var n = teks_(data.nama_usaha, 1, 60);
    if (n === null) return galat_('Nama usaha tidak valid');
    baru.nama_usaha = n;
  }
  if (data.email_pemilik !== undefined) {
    var e = String(data.email_pemilik).trim();
    if (e !== '' && !emailSah_(e)) return galat_('Email tidak valid');
    baru.email_pemilik = e;
  }
  if (data.jam_laporan !== undefined) {
    if (typeof data.jam_laporan !== 'string' || !RE_JAM.test(data.jam_laporan)) return galat_('Jam laporan tidak valid');
    baru.jam_laporan = data.jam_laporan;
  }
  var kunci = Object.keys(baru);
  if (!kunci.length) return galat_('Tidak ada yang diubah');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    kunci.forEach(function (k) { setPengaturan_(k, baru[k]); });
    // Hanya nama kunci yang dicatat, bukan nilainya (email adalah data pribadi).
    catatLog_('simpanPengaturan', peran, kunci.join(', '));
    SpreadsheetApp.flush();
    return sukses_({ pengaturan: bentukPengaturan_(ambilPengaturan_()) });
  } finally {
    lock.releaseLock();
  }
}
