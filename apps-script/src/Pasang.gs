/**
 * Pemasangan pertama kali lewat layar /setup (M8).
 * Alur: editor menjalankan `setup` (membuat tab, dan kode setup bila PIN awal tidak diisi) -> kode tampil di Log ->
 * pemilik membuka /setup, mengisi kode dan data usaha -> aksi `setupAwal` -> kode dihapus. Sekali pakai.
 */
var KUNCI_KODE_SETUP = 'KODE_SETUP';
var HURUF_KODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // tanpa 0/O/1/I
var PANJANG_KODE = 8;
var MAKS_SALAH_SETUP = 5;
var TAHAN_SETUP_DETIK = 300;

function acakKode_() {
  var kode = '';
  var u = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  for (var i = 0; i < PANJANG_KODE; i++) {
    kode += HURUF_KODE.charAt(parseInt(u.substr(i * 2, 2), 16) % HURUF_KODE.length);
  }
  return kode;
}

/** Buat kode setup. paksa=false: biarkan kode yang sudah ada. Mengembalikan kodenya (juga ditulis ke Log editor). */
function buatKodeSetup_(paksa) {
  var props = PropertiesService.getScriptProperties();
  var ada = props.getProperty(KUNCI_KODE_SETUP);
  if (ada && !paksa) return ada;
  var kode = acakKode_();
  props.setProperty(KUNCI_KODE_SETUP, kode);
  Logger.log('KODE SETUP: ' + kode + '  (buka halaman /setup di aplikasi dan isi kode ini. Berlaku sekali.)');
  return kode;
}

/** Fungsi editor: buat kode setup baru dan tampilkan di Log. Ditolak bila PIN pemilik sudah ada. */
function siapkanSetup() {
  if (ambilPengaturan_().hash_pin_pemilik) {
    throw new Error('Pemasangan sudah dilakukan (PIN pemilik sudah ada). Tidak ada kode yang dibuat.');
  }
  return buatKodeSetup_(true);
}

/** True bila layar /setup boleh dipakai: ada kode setup dan belum ada PIN pemilik. */
function perluSetup_() {
  if (!PropertiesService.getScriptProperties().getProperty(KUNCI_KODE_SETUP)) return false;
  if (demoAktif_()) return false; // Sheet demo tidak dipasang lewat /setup
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Pengaturan')) return false;
  return !ambilPengaturan_().hash_pin_pemilik;
}

/** Akun kasir pertama "Kasir 1" dengan PIN dari setup. Tidak dibuat dua kali bila namanya sudah ada. */
function buatKasir1_(hash, garam) {
  var ada = false;
  bacaTabel_('Kasir').baris.forEach(function (b) { if (String(b.nama) === 'Kasir 1') ada = true; });
  if (ada) return 'Kasir 1 sudah ada';
  var sh = tab_('Kasir');
  var waktu = waktuIso_();
  sh.getRange(sh.getLastRow() + 1, 1, 1, 7).setValues([[Utilities.getUuid(), 'Kasir 1', hash, garam, true, waktu, waktu]]);
  return 'Kasir 1 dibuat';
}

/**
 * Aksi `setupAwal` (tanpa token, sekali pakai). data = {kode, nama_usaha, jenis, pin_pemilik, pin_kasir, email}.
 * Jawaban sukses sama dengan `masuk` untuk akun Pemilik. PIN dan kode tidak pernah masuk Log atau pesan galat.
 */
function setupAwal_(data) {
  var cache = CacheService.getScriptCache();
  var tahan = sisaTahan_(cache, 'setup');
  if (tahan > 0) return galat_('Terlalu banyak percobaan', { tahanDetik: tahan });
  if (!perluSetup_()) return galat_('Pemasangan tidak tersedia. Minta kode baru dari editor skrip (jalankan siapkanSetup).');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    if (!perluSetup_()) return galat_('Pemasangan tidak tersedia. Minta kode baru dari editor skrip (jalankan siapkanSetup).');
    var props = PropertiesService.getScriptProperties();

    // 1) Kode lebih dulu: orang yang tidak punya kode tidak boleh mengintip aturan isian.
    var kode = String(data.kode === undefined ? '' : data.kode).toUpperCase().replace(/\s+/g, '');
    if (!samaAman_(kode, String(props.getProperty(KUNCI_KODE_SETUP)))) {
      var salah = (Number(cache.get('salah_setup')) || 0) + 1;
      if (salah >= MAKS_SALAH_SETUP) {
        cache.put('tahan_setup', String(Date.now() + TAHAN_SETUP_DETIK * 1000), TAHAN_SETUP_DETIK);
        cache.remove('salah_setup');
        catatLog_('setupAwal', '', 'kode salah, ditahan ' + TAHAN_SETUP_DETIK + ' detik');
        return galat_('Terlalu banyak percobaan', { tahanDetik: TAHAN_SETUP_DETIK });
      }
      cache.put('salah_setup', String(salah), TAHAN_SETUP_DETIK);
      return galat_('Kode setup salah');
    }

    // 2) Isian.
    var p = ambilPengaturan_();
    if (!p.garam_pin) return galat_('Jalankan setup di editor skrip lebih dulu');
    // Garam PIN baru untuk usaha ini: salinan template membawa garam yang sama ke semua klien, itu tidak boleh dipakai.
    p.garam_pin = Utilities.getUuid() + Utilities.getUuid();
    setPengaturan_('garam_pin', p.garam_pin);
    var nama = teks_(data.nama_usaha, 1, 60);
    if (nama === null) return galat_('Nama usaha wajib diisi, maksimal 60 huruf', { kolom: 'nama_usaha' });
    if (JENIS_USAHA.indexOf(data.jenis) === -1) return galat_('Pilih jenis usaha', { kolom: 'jenis' });
    var email = String(data.email === undefined ? '' : data.email).trim();
    if (!emailSah_(email)) return galat_('Alamat email tidak valid', { kolom: 'email' });
    var g = pesanPinBaru_(data.pin_pemilik, p);
    if (g) return galat_(g, { kolom: 'pin_pemilik' });
    g = pesanPinBaru_(data.pin_kasir, p);
    if (g) return galat_(g, { kolom: 'pin_kasir' });
    if (data.pin_pemilik === data.pin_kasir) return galat_('PIN kasir harus berbeda dari PIN pemilik', { kolom: 'pin_kasir' });

    // 3) Tulis.
    setPengaturan_('nama_usaha', nama);
    setPengaturan_('email_pemilik', email);
    setPengaturan_('hash_pin_kasir', hashPin_(data.pin_kasir, p.garam_pin));
    setPengaturan_('hash_pin_pemilik', hashPin_(data.pin_pemilik, p.garam_pin));
    var kasir1 = buatKasir1_(hashPin_(data.pin_kasir, p.garam_pin), p.garam_pin);
    var jumlah = isiContoh_(data.jenis);
    props.deleteProperty(KUNCI_KODE_SETUP);
    cache.remove('salah_setup');
    bersihkanPengguna_();
    bersihkanDashboard_();
    catatLog_('setupAwal', '', 'selesai, jenis ' + data.jenis + ', ' + jumlah + ' barang contoh, ' + kasir1);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  // Masuk sebagai Pemilik (di luar kunci: masuk_ mengambil kuncinya sendiri).
  return masuk_({ id: 'pemilik', pin: data.pin_pemilik });
}
