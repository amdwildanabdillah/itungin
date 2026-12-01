/**
 * Gambar QRIS statis milik pemilik. Disimpan PRIBADI di Drive (folder "Aset Itungin"), ID berkasnya di Script
 * Properties (tidak ikut tersalin bersama Sheet), dan hanya keluar lewat `ambilQris` setelah token dan peran dicek.
 * Berkas tidak pernah dibagikan. Isi gambar tidak pernah ditulis ke Log.
 */

var NAMA_FOLDER_ASET = 'Aset Itungin';
var MAKS_QRIS_BYTE = 47104; // 46 KB; browser memperkecil ke sekitar 45 KB (data URL sekitar 1,33x, aman di bawah 100 KB per entri cache)
var KUNCI_QRIS = 'qris_file_id';

function qrisAda_() {
  return !!PropertiesService.getScriptProperties().getProperty(KUNCI_QRIS);
}

function folderAset_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('folder_aset');
  if (id) {
    try {
      var f = DriveApp.getFolderById(id);
      if (!f.isTrashed()) return f;
    } catch (e) { /* folder hilang: buat lagi */ }
  }
  var folder = DriveApp.createFolder(NAMA_FOLDER_ASET);
  props.setProperty('folder_aset', folder.getId());
  return folder;
}

/** Byte awal gambar: PNG atau JPEG yang sesungguhnya, cocok dengan jenis yang diklaim. */
function jenisGambarSah_(bytes, mime) {
  var b = function (i) { return bytes[i] & 0xff; };
  if (mime === 'image/png') return bytes.length > 8 && b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47 && b(4) === 0x0d && b(5) === 0x0a && b(6) === 0x1a && b(7) === 0x0a;
  if (mime === 'image/jpeg') return bytes.length > 3 && b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff;
  return false;
}

/** Aksi `simpanQris` (pemilik): data = {gambar: 'data:image/png;base64,...'}. Mengganti gambar lama (dipindah ke sampah Drive). */
function simpanQris_(data, peran) {
  var m = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+\/]+={0,2})$/.exec(String(data.gambar || ''));
  if (!m) return galat_('Gambar harus PNG atau JPEG');
  var bytes;
  try {
    bytes = Utilities.base64Decode(m[2]);
  } catch (e) {
    return galat_('Gambar rusak');
  }
  if (!bytes.length || bytes.length > MAKS_QRIS_BYTE) return galat_('Gambar terlalu besar. Maksimal sekitar 45 KB');
  if (!jenisGambarSah_(bytes, m[1])) return galat_('Isi berkas bukan gambar ' + (m[1] === 'image/png' ? 'PNG' : 'JPEG'));

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var props = PropertiesService.getScriptProperties();
    var lama = props.getProperty(KUNCI_QRIS);
    var ekstensi = m[1] === 'image/png' ? 'png' : 'jpg';
    var file = folderAset_().createFile(Utilities.newBlob(bytes, m[1], 'qris.' + ekstensi));
    props.setProperty(KUNCI_QRIS, file.getId());
    if (lama) {
      try { DriveApp.getFileById(lama).setTrashed(true); } catch (e) { /* sudah tidak ada */ }
    }
    var waktu = waktuIso_();
    setPengaturan_('qris_diperbarui', waktu);
    CacheService.getScriptCache().remove('qris');
    catatLog_('simpanQris', peran, lama ? 'QRIS diganti' : 'QRIS diunggah');
    SpreadsheetApp.flush();
    return sukses_({ diperbarui: waktu });
  } finally {
    lock.releaseLock();
  }
}

/** Aksi `ambilQris` (kasir, pemilik): {ada, gambar, diperbarui}. Hasilnya di-cache karena berkas jarang berubah. */
function ambilQris_() {
  var cache = CacheService.getScriptCache();
  var isi = cache.get('qris');
  if (isi) {
    try { return sukses_(JSON.parse(isi)); } catch (e) { /* baca ulang dari Drive */ }
  }
  var id = PropertiesService.getScriptProperties().getProperty(KUNCI_QRIS);
  if (!id) return sukses_({ ada: false });
  try {
    var file = DriveApp.getFileById(id);
    if (file.isTrashed()) return sukses_({ ada: false });
    var blob = file.getBlob();
    var jenis = blob.getContentType();
    if (jenis !== 'image/png' && jenis !== 'image/jpeg') return sukses_({ ada: false });
    var hasil = {
      ada: true,
      gambar: 'data:' + jenis + ';base64,' + Utilities.base64Encode(blob.getBytes()),
      diperbarui: String(ambilPengaturan_().qris_diperbarui || '')
    };
    try { cache.put('qris', JSON.stringify(hasil), 3600); } catch (e) { /* terlalu besar untuk cache: tidak apa-apa */ }
    return sukses_(hasil);
  } catch (e) {
    return sukses_({ ada: false });
  }
}

/** Aksi `hapusQris` (pemilik): berkas dipindah ke sampah Drive dan QRIS dinonaktifkan. */
function hapusQris_(data, peran) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var props = PropertiesService.getScriptProperties();
    var id = props.getProperty(KUNCI_QRIS);
    if (id) {
      try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* sudah tidak ada */ }
    }
    props.deleteProperty(KUNCI_QRIS);
    setPengaturan_('qris_diperbarui', '');
    CacheService.getScriptCache().remove('qris');
    catatLog_('hapusQris', peran, 'QRIS dihapus');
    SpreadsheetApp.flush();
    return sukses_({ ada: false });
  } finally {
    lock.releaseLock();
  }
}
