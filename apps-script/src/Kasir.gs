/** Kelola akun kasir (pemilik). PIN tidak pernah dikirim balik, dan hash tidak pernah keluar dari server. */

var MAKS_NAMA_KASIR = 30;

function bentukKasir_(b) {
  return { id: String(b.id), nama: String(b.nama), aktif: benar_(b.aktif), dibuat: teksWaktu_(b.dibuat) };
}

/** Aksi `daftarKasir` (pemilik): semua akun kasir, termasuk yang nonaktif. */
function daftarKasir_() {
  var daftar = bacaTabel_('Kasir').baris.filter(function (b) { return b.id; }).map(bentukKasir_);
  daftar.sort(function (a, b) { return a.nama.toLowerCase() < b.nama.toLowerCase() ? -1 : 1; });
  return sukses_({ kasir: daftar });
}

function namaKasirDipakai_(baris, nama, kecualiId) {
  var kecil = nama.toLowerCase();
  return baris.some(function (b) { return String(b.id) !== kecualiId && String(b.nama).toLowerCase() === kecil; });
}

/**
 * Aksi `simpanKasir` (pemilik): data = {id, nama, aktif?, pin?}. Id dibuat di HP. Id baru membuat akun (wajib `pin`);
 * id yang sudah ada mengubah nama dan atau status aktif (PIN tidak diubah di sini, lihat `resetPinKasir`).
 */
function simpanKasir_(data, peran) {
  var id = data.id;
  if (typeof id !== 'string' || !RE_UUID.test(id)) return galat_('Id kasir tidak valid');
  var nama = teks_(data.nama, 1, MAKS_NAMA_KASIR);
  if (nama === null) return galat_('Nama kasir wajib diisi, maksimal ' + MAKS_NAMA_KASIR + ' huruf');
  if (nama.toLowerCase() === 'pemilik') return galat_('Nama itu dicadangkan. Pilih nama lain');
  if (data.aktif !== undefined && typeof data.aktif !== 'boolean') return galat_('Status aktif tidak valid');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var t = bacaTabel_('Kasir');
    var ada = null;
    t.baris.forEach(function (b) { if (String(b.id) === id) ada = b; });
    if (namaKasirDipakai_(t.baris, nama, id)) return galat_('Nama sudah dipakai kasir lain');
    var sh = tab_('Kasir');
    var waktu = waktuIso_();

    if (!ada) {
      var galatPin = pesanPinBaru_(data.pin, ambilPengaturan_());
      if (galatPin) return galat_(galatPin);
      var garam = Utilities.getUuid();
      var baru = [id, nama, hashPin_(data.pin, garam), garam, true, waktu, waktu];
      sh.getRange(sh.getLastRow() + 1, 1, 1, baru.length).setValues([baru]);
      bersihkanPengguna_();
      catatLog_('simpanKasir', peran, 'akun ditambah: ' + nama);
      SpreadsheetApp.flush();
      return sukses_({ kasir: bentukKasir_({ id: id, nama: nama, aktif: true, dibuat: waktu }), baru: true });
    }

    var aktifBaru = data.aktif === undefined ? benar_(ada.aktif) : data.aktif;
    var baris = [id, nama, String(ada.hash_pin), String(ada.garam), aktifBaru, ada.dibuat, waktu];
    sh.getRange(ada._baris, 1, 1, baris.length).setValues([baris]);
    if (benar_(ada.aktif) && !aktifBaru) cabutSesi_(id);
    bersihkanPengguna_();
    bersihkanDashboard_();
    catatLog_('simpanKasir', peran, nama + (benar_(ada.aktif) !== aktifBaru ? (aktifBaru ? ', diaktifkan' : ', dinonaktifkan') : ', diubah'));
    SpreadsheetApp.flush();
    return sukses_({ kasir: bentukKasir_({ id: id, nama: nama, aktif: aktifBaru, dibuat: ada.dibuat }), baru: false });
  } finally {
    lock.releaseLock();
  }
}

/** Aksi `resetPinKasir` (pemilik): data = {id, pin}. Sesi aktif kasir itu dicabut dan kunci salah-PIN dibersihkan. */
function resetPinKasir_(data, peran) {
  var id = data.id;
  if (typeof id !== 'string' || !RE_UUID.test(id)) return galat_('Id kasir tidak valid');
  var galatPin = pesanPinBaru_(data.pin, ambilPengaturan_());
  if (galatPin) return galat_(galatPin);

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var ada = null;
    bacaTabel_('Kasir').baris.forEach(function (b) { if (String(b.id) === id) ada = b; });
    if (!ada) return galat_('Kasir tidak ditemukan');
    var garam = Utilities.getUuid();
    var sh = tab_('Kasir');
    var c = SKEMA.Kasir;
    sh.getRange(ada._baris, c.indexOf('hash_pin') + 1, 1, 2).setValues([[hashPin_(data.pin, garam), garam]]);
    sh.getRange(ada._baris, c.indexOf('diubah') + 1).setValue(waktuIso_());
    cabutSesi_(id);
    bersihkanKunciMasuk_(id);
    catatLog_('resetPinKasir', peran, 'PIN diatur ulang: ' + String(ada.nama));
    SpreadsheetApp.flush();
    return sukses_({ id: id });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Dari editor: atur ulang PIN pemilik bila lupa. Isi Properti Skrip PIN_BARU_PEMILIK (6 angka), lalu jalankan fungsi ini.
 * Propertinya dihapus setelah dipakai. PIN tidak pernah ditulis ke Log.
 */
function aturUlangPinPemilik() {
  var props = PropertiesService.getScriptProperties();
  var pin = props.getProperty('PIN_BARU_PEMILIK');
  if (!pin) throw new Error('Isi PIN_BARU_PEMILIK di Properti Skrip dulu.');
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var p = ambilPengaturan_();
    var galatPin = pesanPinBaru_(pin, p);
    if (galatPin) throw new Error(galatPin + '. Properti tidak diubah.');
    if (!p.garam_pin) throw new Error('garam_pin hilang. Jalankan setup dulu.');
    setPengaturan_('hash_pin_pemilik', hashPin_(pin, p.garam_pin));
    props.deleteProperty('PIN_BARU_PEMILIK');
    cabutSesi_('pemilik');
    bersihkanKunciMasuk_('pemilik');
    catatLog_('aturUlangPinPemilik', 'editor', 'PIN pemilik diatur ulang');
  } finally {
    lock.releaseLock();
  }
}
