/**
 * Mode demo (M8). Hanya hidup di Sheet demo: Pengaturan `mode_demo` = true (diisi lewat fungsi editor `aktifkanModeDemo`;
 * tidak ada aksi web yang bisa menyalakannya). Di Sheet klien semua aksi di sini menolak bekerja.
 * Catatan: resetDemo_ membuang transaksi. Itu sah HANYA di demo (aturan "transaksi tidak pernah dihapus" untuk data klien);
 * karena itu setiap jalur masuk ke resetDemo_ memeriksa demoAktif_().
 */
var NAMA_KASIR_DEMO = 'Kasir Demo';
var BATAS_TULIS_DEMO_BAWAAN = 60;
var JAM_RESET_DEMO_BAWAAN = 2;
var MODAL_AWAL_DEMO = 100000;
var KUNCI_DEMO_CACHE = 'demo_aktif';
var AKSI_TULIS = {
  buatTransaksi: 1, batalkanTransaksi: 1, simpanBarang: 1, barangMasuk: 1, simpanKasir: 1, resetPinKasir: 1,
  bukaShift: 1, tutupShift: 1, simpanQris: 1, hapusQris: 1, simpanPengaturan: 1, cadangkan: 1, resetDemo: 1, koreksiStok: 1, impor: 1, kaitkanKode: 1, lepasKode: 1, buatKode: 1
};

function demoAktif_() {
  var cache = CacheService.getScriptCache();
  var v = cache.get(KUNCI_DEMO_CACHE);
  if (v === null) {
    var aktif = false;
    try { aktif = String(ambilPengaturan_().mode_demo).toLowerCase() === 'true'; } catch (e) { aktif = false; }
    v = aktif ? '1' : '0';
    cache.put(KUNCI_DEMO_CACHE, v, 30);
  }
  return v === '1';
}

function batasTulisDemo_() {
  var n = parseInt(PropertiesService.getScriptProperties().getProperty('BATAS_DEMO_PER_JAM'), 10);
  return n > 0 ? n : BATAS_TULIS_DEMO_BAWAAN;
}

function jamResetDemo_() {
  var v = PropertiesService.getScriptProperties().getProperty('JAM_RESET_DEMO');
  var n = v === null ? NaN : Number(v);
  return n >= 0 && n <= 23 ? n : JAM_RESET_DEMO_BAWAAN;
}

function kunciTulisDemo_() {
  var sekarang = sekarang_();
  return 'tulis_demo_' + hariIni_() + '_' + Utilities.formatDate(sekarang, ZONA, 'HH:mm').slice(0, 2);
}

/** Hitung satu penulisan pada jam ini. false bila batas per jam sudah tercapai. Perkiraan (tanpa kunci). */
function bolehTulisDemo_() {
  var cache = CacheService.getScriptCache();
  var kunci = kunciTulisDemo_();
  var n = Number(cache.get(kunci)) || 0;
  if (n >= batasTulisDemo_()) return false;
  cache.put(kunci, String(n + 1), 3700);
  return true;
}

function kasirDemo_() {
  var hasil = null;
  bacaTabel_('Kasir').baris.forEach(function (b) {
    if (String(b.nama) === NAMA_KASIR_DEMO && benar_(b.aktif)) hasil = { id: String(b.id), nama: NAMA_KASIR_DEMO, peran: 'kasir' };
  });
  return hasil;
}

/**
 * Kembalikan data demo ke keadaan awal untuk `jenis`: transaksi, shift, barang masuk, dan log dikosongkan, barang diisi
 * ulang dari template, kasir selain "Kasir Demo" dibuang (akun itu tetap, jadi sesi yang berjalan tetap sah), QRIS dihapus.
 */
function resetDemo_(jenis) {
  if (!demoAktif_()) return galat_('Aksi tidak dikenal');
  if (JENIS_USAHA.indexOf(jenis) === -1 || jenis === 'kosong') jenis = 'toko';
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return galat_('Server sibuk. Coba lagi.');
  try {
    ['Transaksi', 'ItemTransaksi', 'Shift', 'BarangMasuk', 'Log'].forEach(function (n) { kosongkanTab_(n, function () { return true; }); });
    kosongkanTab_('Barang', function () { return true; });
    kosongkanTab_('Kasir', function (b) { return String(b.nama) !== NAMA_KASIR_DEMO; });
    var p = ambilPengaturan_();
    if (!kasirDemo_()) {
      var garam = Utilities.getUuid();
      var pinAcak = ('000000' + Math.floor(Math.random() * 1000000)).slice(-6); // tidak pernah dipakai siapa pun
      var waktu = waktuIso_();
      var sh = tab_('Kasir');
      sh.getRange(sh.getLastRow() + 1, 1, 1, 7).setValues([[Utilities.getUuid(), NAMA_KASIR_DEMO, hashPin_(pinAcak, garam), garam, true, waktu, waktu]]);
    }
    isiContoh_(jenis, true);

    var props = PropertiesService.getScriptProperties();
    var qris = props.getProperty(KUNCI_QRIS);
    if (qris) {
      try { DriveApp.getFileById(qris).setTrashed(true); } catch (e) { /* sudah tidak ada */ }
      props.deleteProperty(KUNCI_QRIS);
    }
    props.getKeys().forEach(function (k) { if (k.indexOf('peringatan_') === 0 || k.indexOf('coba_') === 0) props.deleteProperty(k); });
    props.deleteProperty(KUNCI_CEK_STOK);
    setPengaturan_('qris_diperbarui', '');
    setPengaturan_('nama_usaha', jenis === 'warkop' ? 'Warkop Demo' : 'Toko Demo');
    setPengaturan_('jenis_demo', jenis);
    setPengaturan_('terakhir_reset_demo', waktuIso_());
    CacheService.getScriptCache().remove('qris');
    bersihkanDashboard_();
    bersihkanPengguna_();
    catatLog_('resetDemo', 'sistem', 'jenis ' + jenis);
    SpreadsheetApp.flush();
    return sukses_({ jenis: jenis });
  } finally {
    lock.releaseLock();
  }
}

/** Aksi `resetDemo` (pemilik demo): kembali ke data awal untuk jenis yang sedang dipakai. */
function resetDemoAksi_(data, peran) {
  if (!demoAktif_()) return galat_('Hanya tersedia di mode demo');
  var jenis = String(ambilPengaturan_().jenis_demo || 'toko');
  return resetDemo_(jenis);
}

/**
 * Aksi `masukDemo` (tanpa token, hanya mode demo): data = {jenis: 'toko'|'warkop', peran?: 'pemilik'|'kasir'}.
 * Masuk tanpa PIN. Bila jenis beda dari yang dimuat, data direset ke jenis itu. Shift langsung terbuka.
 */
function masukDemo_(data) {
  if (!demoAktif_()) return galat_('Aksi tidak dikenal');
  var jenis = data && data.jenis;
  if (jenis !== 'toko' && jenis !== 'warkop') return galat_('Pilih Toko atau Warkop');
  var peran = data.peran === undefined ? 'pemilik' : data.peran;
  if (peran !== 'pemilik' && peran !== 'kasir') return galat_('Peran tidak valid');

  var p = ambilPengaturan_();
  if (String(p.jenis_demo) !== jenis || !kasirDemo_()) {
    // Reset ikut dihitung batas tulis. Bila batas tercapai, pengunjung masuk dengan data yang ada.
    if (bolehTulisDemo_()) {
      var h = resetDemo_(jenis);
      if (!h.ok) return h;
    }
  }
  var akun = peran === 'pemilik' ? { id: 'pemilik', nama: 'Pemilik', peran: 'pemilik' } : kasirDemo_();
  if (!akun) return galat_('Demo belum siap. Coba lagi sebentar.');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return galat_('Server sibuk. Coba lagi.');
  var token;
  try {
    token = terbitkanSesi_(akun);
  } finally {
    lock.releaseLock();
  }
  if (!shiftTerbukaUntuk_(akun.id)) {
    bukaShift_({ id: Utilities.getUuid(), modal_awal: MODAL_AWAL_DEMO }, akun.peran, { id: akun.id, nama: akun.nama, peran: akun.peran });
  }
  return sukses_({ token: token, peran: akun.peran, id: akun.id, nama: akun.nama, shiftTerbuka: true });
}

/** Fungsi editor: jadikan Sheet ini Sheet DEMO (mode_demo=true, kasir demo, data toko, pemicu reset malam). */
function aktifkanModeDemo() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    setPengaturan_('mode_demo', 'true');
    PropertiesService.getScriptProperties().deleteProperty(KUNCI_KODE_SETUP);
    CacheService.getScriptCache().remove(KUNCI_DEMO_CACHE);
  } finally {
    lock.releaseLock();
  }
  var h = resetDemo_('toko');
  if (!h.ok) throw new Error(h.galat);
  pasangPemicu_();
  Logger.log('Mode demo aktif (jenis toko). Isi VITE_MODE_DEMO=true pada penerapan web demo.');
}
