// Itungin v0.10.0: seluruh skrip dalam satu berkas (MIT, Vixel Creative).
// Tempel di Kode.gs dan hapus berkas .gs lain. Lihat panduan/perbarui-klien-lama.md.

// ===== Auth.gs =====
/** Akun, PIN, token sesi, dan pembatasan percobaan per akun. Semua dihitung di server. */

var PANJANG_PIN = 6;
var MAKS_SALAH = 5;
var TAHAN_DETIK = 30;
var TAHAN_LAMA_DETIK = 300;
var SIKLUS_TAHAN_LAMA = 3; // penahanan ke-3 dalam jendela 15 menit (15 salah beruntun) menahan 5 menit
var JENDELA_SALAH_DETIK = 900;
var TOKEN_DETIK = 6 * 60 * 60; // maksimal CacheService
var PREFIKS_TOKEN = 'tok2_';

function hashPin_(pin, garam) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    garam + ':' + pin,
    Utilities.Charset.UTF_8
  );
  return bytes
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); })
    .join('');
}

/** Pembandingan tanpa berhenti di karakter pertama yang beda. */
function samaAman_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var beda = 0;
  for (var i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
}

/** PIN lemah: semua angka sama (111111) atau berurutan naik atau turun (123456, 654321). */
function pinLemah_(pin) {
  var d = pin.split('').map(Number);
  var sama = true, naik = true, turun = true;
  for (var i = 1; i < d.length; i++) {
    if (d[i] !== d[0]) sama = false;
    if (d[i] - d[i - 1] !== 1) naik = false;
    if (d[i] - d[i - 1] !== -1) turun = false;
  }
  return sama || naik || turun;
}

/**
 * Pemeriksaan PIN baru (kelola kasir, atur ulang PIN). Mengembalikan pesan galat, atau '' bila boleh.
 * Aturan PIN lemah DILEWATI di mode demo (`mode_demo` = true), supaya demo M8 bisa memakai PIN sederhana.
 */
function pesanPinBaru_(pin, p) {
  if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) return 'PIN harus ' + PANJANG_PIN + ' angka';
  if (String((p || {}).mode_demo).toLowerCase() === 'true') return '';
  if (pinLemah_(pin)) return 'PIN terlalu mudah ditebak. Jangan pakai angka sama atau berurutan';
  return '';
}

function sisaTahan_(cache, id) {
  var sampai = Number(cache.get('tahan_' + id));
  if (!sampai) return 0;
  var sisa = Math.ceil((sampai - Date.now()) / 1000);
  return sisa > 0 ? sisa : 0;
}

/** Akun yang boleh masuk: 'pemilik' (PIN di Pengaturan) atau kasir aktif (tab Kasir). null bila tidak ada. */
function cariAkun_(id, p) {
  if (id === 'pemilik') {
    return { id: 'pemilik', nama: 'Pemilik', peran: 'pemilik', hash: String(p.hash_pin_pemilik || ''), garam: String(p.garam_pin || '') };
  }
  var baris = bacaTabel_('Kasir').baris;
  for (var i = 0; i < baris.length; i++) {
    var b = baris[i];
    if (String(b.id) === id && benar_(b.aktif)) {
      return { id: String(b.id), nama: String(b.nama), peran: 'kasir', hash: String(b.hash_pin), garam: String(b.garam) };
    }
  }
  return null;
}

/** Aksi `masuk`: data = {id, pin}. Jawaban sukses = {token, peran, id, nama}. */
function masuk_(data) {
  var id = data && data.id;
  var pin = data && data.pin;
  if (typeof id !== 'string' || id.length === 0 || id.length > 40) return galat_('Pilih nama dulu');
  if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) return galat_('PIN harus ' + PANJANG_PIN + ' angka');
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Kasir')) return galat_('Jalankan setup lalu coba lagi');

  var cache = CacheService.getScriptCache();
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sisa = sisaTahan_(cache, id);
    if (sisa > 0) return galat_('Terlalu banyak percobaan', { tahanDetik: sisa });

    var p = ambilPengaturan_();
    var akun = cariAkun_(id, p);
    var cocok = false;
    if (akun && akun.hash && akun.garam) {
      cocok = samaAman_(hashPin_(pin, akun.garam), akun.hash);
    } else {
      hashPin_(pin, 'x'); // waktu kerja serupa untuk akun yang tidak ada
    }

    if (!cocok) {
      var salah = (Number(cache.get('salah_' + id)) || 0) + 1;
      if (salah >= MAKS_SALAH) {
        var siklus = (Number(cache.get('siklus_' + id)) || 0) + 1;
        var durasi = siklus >= SIKLUS_TAHAN_LAMA ? TAHAN_LAMA_DETIK : TAHAN_DETIK;
        cache.put('tahan_' + id, String(Date.now() + durasi * 1000), durasi);
        cache.put('siklus_' + id, String(siklus), JENDELA_SALAH_DETIK);
        cache.remove('salah_' + id);
        catatLog_('masuk', akun ? akun.peran : '', 'salah, ditahan ' + durasi + ' detik');
        return galat_('Terlalu banyak percobaan', { tahanDetik: durasi });
      }
      cache.put('salah_' + id, String(salah), JENDELA_SALAH_DETIK);
      catatLog_('masuk', akun ? akun.peran : '', 'salah');
      return galat_('PIN salah');
    }

    cache.remove('salah_' + id);
    cache.remove('siklus_' + id);
    var token = terbitkanSesi_(akun);
    catatLog_('masuk', akun.peran, 'berhasil: ' + akun.nama);
    return sukses_({ token: token, peran: akun.peran, id: akun.id, nama: akun.nama, shiftTerbuka: !!shiftTerbukaUntuk_(akun.id) });
  } finally {
    lock.releaseLock();
  }
}

/** Terbitkan token sesi untuk akun {id, nama, peran} dan catat per akun. Pemanggil memegang LockService. */
function terbitkanSesi_(akun) {
  var cache = CacheService.getScriptCache();
  var token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  cache.put(PREFIKS_TOKEN + token, JSON.stringify({ id: akun.id, nama: akun.nama, peran: akun.peran, t: Date.now() }), TOKEN_DETIK);
  catatTokenAkun_(cache, akun.id, token);
  return token;
}

/** Daftar token aktif per akun (maksimal 10 terakhir) supaya bisa dicabut saat akun dinonaktifkan atau PIN diatur ulang. */
function catatTokenAkun_(cache, id, token) {
  var daftar = [];
  try { daftar = JSON.parse(cache.get('tokens_' + id) || '[]'); } catch (e) { daftar = []; }
  daftar.push(token);
  cache.put('tokens_' + id, JSON.stringify(daftar.slice(-10)), TOKEN_DETIK);
}

/**
 * Cabut semua sesi akun (dinonaktifkan, PIN diatur ulang). Token yang tercatat dihapus, dan penanda pencabutan
 * bertanda waktu menolak token LAMA yang tidak tercatat (misalnya daftar token terhapus dari cache). Login baru
 * sesudah pencabutan sah karena diterbitkan lebih akhir dari penanda. Penanda hidup sepanjang umur token (6 jam),
 * jadi mengaktifkan akun kembali tidak menghidupkan token lama. Pemanggil memegang LockService.
 */
function cabutSesi_(id) {
  var cache = CacheService.getScriptCache();
  var daftar = [];
  try { daftar = JSON.parse(cache.get('tokens_' + id) || '[]'); } catch (e) { daftar = []; }
  daftar.forEach(function (t) { cache.remove(PREFIKS_TOKEN + t); });
  cache.remove('tokens_' + id);
  cache.put('cabut_' + id, String(Date.now()), TOKEN_DETIK);
}

function bersihkanKunciMasuk_(id) {
  var cache = CacheService.getScriptCache();
  cache.remove('salah_' + id);
  cache.remove('tahan_' + id);
  cache.remove('siklus_' + id);
}

/** Aksi `daftarPengguna` (tanpa token): hanya nama dan id untuk layar Masuk. */
function daftarPengguna_() {
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Kasir')) return galat_('Jalankan setup lalu coba lagi');
  var cache = CacheService.getScriptCache();
  var isi = cache.get('pengguna');
  if (isi) {
    try {
      var cached = JSON.parse(isi);
      cached.perluSetup = perluSetup_(); // tidak ikut di-cache: berubah begitu setup selesai
      return sukses_(cached);
    } catch (e) { /* hitung ulang */ }
  }
  var kasir = bacaTabel_('Kasir').baris
    .filter(function (b) { return b.id && benar_(b.aktif); })
    .map(function (b) { return { id: String(b.id), nama: String(b.nama), peran: 'kasir' }; });
  kasir.sort(function (a, b) { return a.nama.toLowerCase() < b.nama.toLowerCase() ? -1 : 1; });
  var hasil = { pengguna: [{ id: 'pemilik', nama: 'Pemilik', peran: 'pemilik' }].concat(kasir) };
  cache.put('pengguna', JSON.stringify(hasil), 60);
  hasil.perluSetup = perluSetup_();
  return sukses_(hasil);
}

function bersihkanPengguna_() {
  CacheService.getScriptCache().remove('pengguna');
}

/** Kembalikan {id, nama, peran} bila token sah, selain itu null. */
function sesiDariToken_(token) {
  if (typeof token !== 'string' || token.length < 32 || token.length > 100) return null;
  var cache = CacheService.getScriptCache();
  var isi = cache.get(PREFIKS_TOKEN + token);
  if (!isi) return null;
  var sesi;
  try {
    sesi = JSON.parse(isi);
  } catch (e) {
    return null;
  }
  if (!sesi || !sesi.id || !sesi.peran) return null;
  var cabut = Number(cache.get('cabut_' + sesi.id)) || 0;
  if (cabut && !(sesi.t >= cabut)) return null; // diterbitkan sebelum pencabutan
  return sesi;
}

/** Lempar galat AUTH bila token tidak sah atau peran tidak termasuk daftar. Mengembalikan sesi {id, nama, peran}. */
function wajibPeran_(token, perans) {
  var sesi = sesiDariToken_(token);
  if (!sesi || perans.indexOf(sesi.peran) === -1) {
    var err = new Error('auth');
    err.kode = 'AUTH';
    throw err;
  }
  return sesi;
}

// ===== Barang.gs =====
/** Kelola barang dan barang masuk (kulakan). Semua penulisan di bawah LockService. */

var MAKS_STOK = 1000000000;
var MAKS_BATAS = 1000000;
var MAKS_MASUK = 1000000;

function teks_(v, min, maks) {
  if (typeof v !== 'string') return null;
  var t = v.replace(/\s+/g, ' ').trim();
  return t.length >= min && t.length <= maks ? t : null;
}

/**
 * Aksi `simpanBarang` (pemilik): upsert berdasarkan id dari HP, jadi simpan ganda tidak membuat barang ganda.
 * data = {id, nama, kategori, satuan, harga_jual, harga_modal, stok, batas_minimum, aktif, stokLama?}
 * Stok barang yang sudah ada hanya berubah bila `stok` beda dari `stokLama` (koreksi), dan hanya jika stok di
 * Sheet masih sama dengan `stokLama`. Bila sudah berubah (misalnya ada penjualan), koreksi ditolak.
 */
function simpanBarang_(data, peran) {
  var id = data.id;
  if (typeof id !== 'string' || !RE_UUID.test(id)) return galat_('Id barang tidak valid');
  var nama = teks_(data.nama, 1, 100);
  var kategori = data.kategori === undefined || data.kategori === '' ? '' : teks_(data.kategori, 1, 40);
  var satuan = teks_(data.satuan, 1, 20);
  if (nama === null) return galat_('Nama barang tidak valid');
  if (kategori === null) return galat_('Kategori tidak valid');
  if (satuan === null) return galat_('Satuan tidak valid');
  if (!bulat_(data.harga_jual, 0, MAKS_UANG) || !bulat_(data.harga_modal, 0, MAKS_UANG)) {
    return galat_('Harga tidak valid');
  }
  if (!bulat_(data.stok, 0, MAKS_STOK)) return galat_('Stok tidak valid');
  if (!bulat_(data.batas_minimum, 0, MAKS_BATAS)) return galat_('Batas minimum tidak valid');
  if (typeof data.aktif !== 'boolean') return galat_('Status aktif tidak valid');
  if (data.stokLama !== undefined && !bulat_(data.stokLama, -MAKS_STOK, MAKS_STOK)) {
    return galat_('Stok lama tidak valid');
  }

  var kodeBaru = periksaDaftarKode_(data.kode); // hanya dipakai untuk barang baru; barang lama: lewat kaitkanKode/lepasKode
  if (kodeBaru.galat) return galat_(kodeBaru.galat, { kolom: 'kode' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var sh = tab_('Barang');
    var t = bacaTabel_('Barang');
    var ada = null;
    for (var i = 0; i < t.baris.length; i++) {
      if (String(t.baris[i].id) === id) { ada = t.baris[i]; break; }
    }
    var waktu = waktuIso_();

    if (!ada) {
      for (var q = 0; q < kodeBaru.kode.length; q++) {
        var pemilikLama = pemilikKode_(t.baris, kodeBaru.kode[q], id);
        if (pemilikLama) return galat_('Kode ini sudah dipakai barang "' + String(pemilikLama.nama) + '"', { kolom: 'kode', kode: 'bentrok', pemilik: String(pemilikLama.nama) });
      }
      var baru = [id, nama, kategori, satuan, data.harga_jual, data.harga_modal, data.stok, data.batas_minimum, data.aktif, waktu, waktu, kodeBaru.kode.join('|')];
      sh.getRange(sh.getLastRow() + 1, 1, 1, baru.length).setValues([baru]); // kolom kode sudah berformat teks (setup)
      if (data.stok !== 0) catatRiwayatStok_(Utilities.getUuid(), waktu, { id: id, nama: nama }, data.stok, data.harga_modal, peran, 'awal', 'Barang baru', 0, data.stok);
      bersihkanDashboard_();
      catatLog_('simpanBarang', peran, nama + ' ditambah');
      SpreadsheetApp.flush();
      return sukses_({ barang: bentukBarang_({ id: id, nama: nama, kategori: kategori, satuan: satuan, harga_jual: data.harga_jual, harga_modal: data.harga_modal, stok: data.stok, batas_minimum: data.batas_minimum, aktif: data.aktif, diubah: waktu, kode: kodeBaru.kode.join('|') }, true), baru: true });
    }

    var stok = Number(ada.stok);
    var koreksi = data.stokLama !== undefined && data.stok !== data.stokLama;
    if (koreksi) {
      if (stok !== data.stokLama) {
        return galat_('Stok sudah berubah jadi ' + stok + '. Muat ulang lalu coba lagi.', { stokSekarang: stok });
      }
      stok = data.stok;
    }
    var baris = [id, nama, kategori, satuan, data.harga_jual, data.harga_modal, stok, data.batas_minimum, data.aktif, ada.dibuat, waktu];
    sh.getRange(ada._baris, 1, 1, baris.length).setValues([baris]);
    if (koreksi) catatRiwayatStok_(Utilities.getUuid(), waktu, { id: id, nama: nama }, stok - Number(ada.stok), data.harga_modal, peran, 'koreksi', 'Ubah lewat formulir barang', Number(ada.stok), stok);
    bersihkanDashboard_();
    if (data.aktif && menipis_(stok, data.batas_minimum)) tandaiCekStok_();
    catatLog_('simpanBarang', peran, nama + (koreksi ? ' stok ' + Number(ada.stok) + ' -> ' + stok : ' diubah') + (benar_(ada.aktif) !== data.aktif ? (data.aktif ? ', diaktifkan' : ', dinonaktifkan') : ''));
    SpreadsheetApp.flush();
    return sukses_({ barang: bentukBarang_({ id: id, nama: nama, kategori: kategori, satuan: satuan, harga_jual: data.harga_jual, harga_modal: data.harga_modal, stok: stok, batas_minimum: data.batas_minimum, aktif: data.aktif, diubah: waktu, kode: ada.kode }, true), baru: false });
  } finally {
    lock.releaseLock();
  }
}

function angkaAtauNullStok_(v) {
  return v === '' || v === undefined || v === null ? null : Number(v);
}

function bentukMasuk_(m) {
  return {
    id: String(m.id),
    waktu: teksWaktu_(m.waktu),
    id_barang: String(m.id_barang),
    nama_barang: String(m.nama_barang),
    jumlah: Number(m.jumlah),
    harga_modal: Number(m.harga_modal),
    oleh: String(m.oleh),
    jenis: String(m.jenis || 'masuk'), // baris lama (sebelum M8) kosong = masuk
    alasan: String(m.alasan || ''),
    stok_sebelum: angkaAtauNullStok_(m.stok_sebelum),
    stok_sesudah: angkaAtauNullStok_(m.stok_sesudah)
  };
}

/**
 * Jejak perubahan stok oleh pemilik: satu baris di tab BarangMasuk. jenis = masuk | koreksi | awal.
 * `jumlah` bertanda (selisih stok). Pemanggil memegang LockService.
 */
function catatRiwayatStok_(id, waktu, barang, jumlah, hargaModal, oleh, jenis, alasan, sebelum, sesudah) {
  var sh = tab_('BarangMasuk');
  var baris = [id, waktu, String(barang.id), String(barang.nama), jumlah, hargaModal, oleh, jenis, alasan, sebelum, sesudah];
  sh.getRange(sh.getLastRow() + 1, 1, 1, baris.length).setValues([baris]);
}

/**
 * Aksi `barangMasuk` (pemilik): data = {id, id_barang, jumlah, harga_modal}.
 * Stok bertambah, harga modal barang menjadi harga kulakan terakhir, dan satu baris dicatat di BarangMasuk.
 * Id yang sama dikirim lagi mengembalikan catatan lama tanpa menambah stok lagi.
 */
function barangMasuk_(data, peran) {
  var id = data.id;
  if (typeof id !== 'string' || !RE_UUID.test(id)) return galat_('Id tidak valid');
  if (typeof data.id_barang !== 'string') return galat_('Barang tidak valid');
  if (!bulat_(data.jumlah, 1, MAKS_MASUK)) return galat_('Jumlah tidak valid');
  if (!bulat_(data.harga_modal, 0, MAKS_UANG)) return galat_('Harga modal tidak valid');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var masuk = bacaTabel_('BarangMasuk').baris;
    for (var i = 0; i < masuk.length; i++) {
      if (String(masuk[i].id) === id) {
        var b0 = null;
        bacaTabel_('Barang').baris.forEach(function (b) { if (String(b.id) === String(masuk[i].id_barang)) b0 = b; });
        return sukses_({ entri: bentukMasuk_(masuk[i]), stok: b0 ? Number(b0.stok) : null, harga_modal: b0 ? Number(b0.harga_modal) : null, ulang: true });
      }
    }

    var barang = null;
    bacaTabel_('Barang').baris.forEach(function (b) { if (String(b.id) === data.id_barang) barang = b; });
    if (!barang) return galat_('Barang tidak ditemukan');
    var stokBaru = Number(barang.stok) + data.jumlah;
    if (stokBaru > MAKS_STOK) return galat_('Stok terlalu besar');

    var waktu = waktuIso_();
    var shB = tab_('Barang');
    shB.getRange(barang._baris, SKEMA.Barang.indexOf('harga_modal') + 1).setValue(data.harga_modal);
    var peta = {};
    peta[barang._baris] = stokBaru;
    perbaruiStokBaris_(peta, waktu);

    catatRiwayatStok_(id, waktu, barang, data.jumlah, data.harga_modal, peran, 'masuk', '', Number(barang.stok), stokBaru);
    bersihkanDashboard_();
    catatLog_('barangMasuk', peran, String(barang.nama) + ' +' + data.jumlah);
    SpreadsheetApp.flush();

    return sukses_({
      entri: bentukMasuk_({ id: id, waktu: waktu, id_barang: barang.id, nama_barang: barang.nama, jumlah: data.jumlah, harga_modal: data.harga_modal, oleh: peran, jenis: 'masuk', alasan: '', stok_sebelum: Number(barang.stok), stok_sesudah: stokBaru }),
      stok: stokBaru,
      harga_modal: data.harga_modal,
      ulang: false
    });
  } finally {
    lock.releaseLock();
  }
}

/** Aksi `riwayatBarangMasuk` (pemilik): 50 catatan perubahan stok terakhir (masuk, koreksi, awal), terbaru dulu. */
function riwayatBarangMasuk_() {
  var baris = bacaTabel_('BarangMasuk').baris;
  var akhir = baris.slice(-50).reverse().map(bentukMasuk_);
  return sukses_({ entri: akhir });
}

/**
 * Aksi `koreksiStok` (pemilik): data = {id, id_barang, stok_lama, stok_baru, alasan}.
 * Mengganti stok dengan angka yang benar (hasil hitung fisik, barang rusak, dan sebagainya). Alasan wajib. Ditolak bila stok di
 * server sudah berbeda dari `stok_lama` (ada penjualan sejak layar dibuka). Id yang sama tidak diterapkan dua kali.
 */
function koreksiStok_(data, peran) {
  var id = data.id;
  if (typeof id !== 'string' || !RE_UUID.test(id)) return galat_('Id tidak valid');
  if (typeof data.id_barang !== 'string') return galat_('Barang tidak valid');
  if (!bulat_(data.stok_baru, -MAKS_STOK, MAKS_STOK) || !bulat_(data.stok_lama, -MAKS_STOK, MAKS_STOK)) return galat_('Stok tidak valid');
  var alasan = teks_(data.alasan, 3, 100);
  if (alasan === null) return galat_('Isi alasan koreksi (3 sampai 100 huruf)', { kolom: 'alasan' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var riwayat = bacaTabel_('BarangMasuk').baris;
    for (var i = 0; i < riwayat.length; i++) {
      if (String(riwayat[i].id) === id) {
        var b0 = null;
        bacaTabel_('Barang').baris.forEach(function (b) { if (String(b.id) === String(riwayat[i].id_barang)) b0 = b; });
        return sukses_({ entri: bentukMasuk_(riwayat[i]), stok: b0 ? Number(b0.stok) : null, ulang: true });
      }
    }
    var barang = null;
    bacaTabel_('Barang').baris.forEach(function (b) { if (String(b.id) === data.id_barang) barang = b; });
    if (!barang) return galat_('Barang tidak ditemukan');
    var stok = Number(barang.stok);
    if (stok !== data.stok_lama) return galat_('Stok sudah berubah jadi ' + stok + '. Muat ulang lalu coba lagi.', { stokSekarang: stok });
    if (data.stok_baru === stok) return galat_('Stok sudah sama, tidak ada yang dikoreksi', { kolom: 'stok_baru' });

    var waktu = waktuIso_();
    var peta = {};
    peta[barang._baris] = data.stok_baru;
    perbaruiStokBaris_(peta, waktu);
    catatRiwayatStok_(id, waktu, barang, data.stok_baru - stok, Number(barang.harga_modal), peran, 'koreksi', alasan, stok, data.stok_baru);
    bersihkanDashboard_();
    if (benar_(barang.aktif) && menipis_(data.stok_baru, barang.batas_minimum)) tandaiCekStok_();
    catatLog_('koreksiStok', peran, String(barang.nama) + ' ' + stok + ' -> ' + data.stok_baru + ' (' + alasan + ')');
    SpreadsheetApp.flush();
    return sukses_({
      entri: bentukMasuk_({ id: id, waktu: waktu, id_barang: barang.id, nama_barang: barang.nama, jumlah: data.stok_baru - stok, harga_modal: Number(barang.harga_modal), oleh: peran, jenis: 'koreksi', alasan: alasan, stok_sebelum: stok, stok_sesudah: data.stok_baru }),
      stok: data.stok_baru,
      ulang: false
    });
  } finally {
    lock.releaseLock();
  }
}

// ===== Contoh.gs =====
/**
 * Template data contoh. nama, kategori, satuan, harga_jual, harga_modal, stok, batas_minimum.
 * Uang bilangan bulat; harga modal selalu di bawah harga jual. Dipakai setup pertama kali dan (nanti) mode demo.
 */
var CONTOH_BARANG = {
  toko: [
    ['Mi Instan Goreng', 'Makanan', 'bungkus', 3500, 2900, 40, 10],
    ['Mi Instan Soto', 'Makanan', 'bungkus', 3300, 2800, 40, 10],
    ['Roti Tawar', 'Makanan', 'bungkus', 16000, 13500, 4, 5],
    ['Telur Ayam', 'Sembako', 'butir', 2500, 2200, 60, 12],
    ['Beras 1 kg', 'Sembako', 'kg', 14000, 12500, 25, 5],
    ['Gula Pasir 1 kg', 'Sembako', 'kg', 17000, 15500, 20, 5],
    ['Minyak Goreng 1 L', 'Sembako', 'botol', 18000, 16500, 15, 4],
    ['Kopi Sachet', 'Minuman', 'sachet', 1500, 1200, 80, 20],
    ['Teh Botol', 'Minuman', 'botol', 5000, 3800, 30, 6],
    ['Air Mineral 600 ml', 'Minuman', 'botol', 3500, 2500, 48, 12],
    ['Susu Kental Manis', 'Minuman', 'kaleng', 12500, 10500, 0, 3],
    ['Sabun Mandi', 'Kebersihan', 'pcs', 4500, 3600, 18, 5],
    ['Deterjen Sachet', 'Kebersihan', 'sachet', 1500, 1100, 50, 10]
  ],
  warkop: [
    ['Kopi Hitam', 'Minuman', 'gelas', 5000, 1500, 100, 20],
    ['Kopi Susu', 'Minuman', 'gelas', 8000, 3000, 80, 15],
    ['Teh Manis Panas', 'Minuman', 'gelas', 4000, 1000, 100, 20],
    ['Es Teh Manis', 'Minuman', 'gelas', 5000, 1200, 100, 20],
    ['Susu Jahe', 'Minuman', 'gelas', 7000, 2500, 40, 10],
    ['Air Mineral 600 ml', 'Minuman', 'botol', 4000, 2500, 48, 12],
    ['Mi Rebus Telur', 'Makanan', 'porsi', 12000, 7500, 30, 8],
    ['Mi Goreng Telur', 'Makanan', 'porsi', 13000, 8000, 30, 8],
    ['Nasi Telur', 'Makanan', 'porsi', 12000, 7000, 25, 6],
    ['Roti Bakar Cokelat', 'Makanan', 'porsi', 10000, 5500, 20, 5],
    ['Pisang Goreng', 'Gorengan', 'buah', 2000, 900, 60, 15],
    ['Tahu Isi', 'Gorengan', 'buah', 2000, 900, 50, 15],
    ['Tempe Mendoan', 'Gorengan', 'buah', 2000, 800, 4, 15],
    ['Kerupuk', 'Camilan', 'bungkus', 1000, 600, 80, 20]
  ],
  kosong: []
};

var JENIS_USAHA = ['toko', 'warkop', 'kosong'];

/**
 * Kode contoh untuk mode demo: EAN-13 berawalan 200 (rentang "pemakaian dalam toko" yang tidak pernah dipakai produk sungguhan),
 * sehingga tidak bentrok dengan barcode kemasan asli dan sah dibaca pemindai (angka pemeriksa dihitung). Satu barang satu kode.
 * Barang ke-`urut` (mulai 1) pada jenis usaha `jenis`: 200 + 1 digit jenis + 8 digit urutan + angka pemeriksa.
 */
function kodeContoh_(jenis, urut) {
  var digit = String(JENIS_USAHA.indexOf(jenis) + 1);
  var isi = '200' + digit + ('00000000' + urut).slice(-8);
  var jumlah = 0;
  for (var i = 0; i < 12; i++) jumlah += Number(isi.charAt(i)) * (i % 2 === 0 ? 1 : 3);
  return isi + String((10 - (jumlah % 10)) % 10);
}

/**
 * Isi barang contoh sesuai jenis. Hanya bila tab Barang masih kosong (tidak pernah menimpa data).
 * `denganKode` (mode demo): tiap barang diberi satu kode contoh (kodeContoh_) supaya demo bisa memindai lembar label.
 * Pemanggil memegang LockService. Mengembalikan jumlah barang yang diisi (0 bila kosong atau sudah ada isinya).
 */
function isiContoh_(jenis, denganKode) {
  var contoh = CONTOH_BARANG[jenis];
  if (!contoh || !contoh.length) return 0;
  var sh = tab_('Barang');
  if (sh.getLastRow() > 1) return 0;
  var sekarang = waktuIso_();
  var baris = contoh.map(function (c, i) {
    return [Utilities.getUuid(), c[0], c[1], c[2], c[3], c[4], c[5], c[6], true, sekarang, sekarang, denganKode ? kodeContoh_(jenis, i + 1) : ''];
  });
  if (denganKode) sh.getRange(2, SKEMA.Barang.indexOf('kode') + 1, baris.length, 1).setNumberFormat('@'); // supaya "2001..." tetap teks
  sh.getRange(2, 1, baris.length, SKEMA.Barang.length).setValues(baris);
  return baris.length;
}

// ===== Data.gs =====
/** Baca dan tulis tab Sheet. M1: hanya tab Pengaturan dan Log. */

var ZONA = 'Asia/Jakarta';

/** Satu-satunya sumber "sekarang", supaya waktu bisa diatur saat pengujian. */
function sekarang_() {
  return new Date();
}

function waktuIso_() {
  return Utilities.formatDate(sekarang_(), ZONA, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function tab_(nama) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nama);
  if (!sh) throw new Error('Tab belum dibuat: ' + nama + '. Jalankan setup.');
  return sh;
}

/** Pengaturan sebagai objek {kunci: nilai teks}. */
function ambilPengaturan_() {
  var sh = tab_('Pengaturan');
  var n = sh.getLastRow() - 1;
  var hasil = {};
  if (n < 1) return hasil;
  var v = sh.getRange(2, 1, n, 2).getValues();
  for (var i = 0; i < v.length; i++) {
    if (v[i][0] === '') continue;
    var nilai = v[i][1];
    // Sheets bisa mengubah "08:30" menjadi nilai waktu bila selnya bukan teks. Dikembalikan ke "HH:mm" agar tidak diam-diam hilang.
    if (Object.prototype.toString.call(nilai) === '[object Date]') nilai = Utilities.formatDate(nilai, ZONA, 'HH:mm');
    hasil[String(v[i][0])] = String(nilai);
  }
  return hasil;
}

/**
 * Isi atau tambah satu kunci Pengaturan. Pemanggil wajib memegang LockService.
 * Sel diberi format teks SEBELUM ditulis: kalau tidak, Google Sheets mengubah "08:30" jadi waktu dan "true" jadi boolean.
 */
function setPengaturan_(kunci, nilai) {
  var sh = tab_('Pengaturan');
  var n = sh.getLastRow() - 1;
  if (n >= 1) {
    var k = sh.getRange(2, 1, n, 1).getValues();
    for (var i = 0; i < k.length; i++) {
      if (String(k[i][0]) === kunci) {
        sh.getRange(i + 2, 2).setNumberFormat('@').setValue(String(nilai));
        return;
      }
    }
  }
  sh.getRange(sh.getLastRow() + 1, 1, 1, 2).setNumberFormat('@').setValues([[kunci, String(nilai)]]);
}

/** Catat ke tab Log. Jangan pernah mengirim PIN atau token ke sini. Pemanggil memegang LockService. */
function catatLog_(aksi, peran, hasil) {
  tab_('Log').appendRow([waktuIso_(), aksi, peran || '', hasil]);
}

/** Seluruh isi tab sebagai {kolom, baris:[{_baris, ...nilai}]}. _baris = nomor baris di Sheet (mulai 2). */
function bacaTabel_(nama) {
  var sh = tab_(nama);
  var kolom = SKEMA[nama];
  var n = sh.getLastRow() - 1;
  var baris = [];
  if (n >= 1) {
    var v = sh.getRange(2, 1, n, kolom.length).getValues();
    for (var i = 0; i < v.length; i++) {
      var o = { _baris: i + 2 };
      for (var j = 0; j < kolom.length; j++) o[kolom[j]] = v[i][j];
      baris.push(o);
    }
  }
  return { kolom: kolom, baris: baris };
}

function benar_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}

/** Waktu dari sel Sheet sebagai teks ISO (jaga-jaga bila Sheets sempat mengubahnya jadi tanggal). */
function teksWaktu_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return Utilities.formatDate(v, ZONA, "yyyy-MM-dd'T'HH:mm:ssXXX");
  }
  return String(v);
}

function hariIni_() {
  return Utilities.formatDate(sekarang_(), ZONA, 'yyyy-MM-dd');
}

/** Bentuk barang untuk jawaban. `lengkap` menambah harga modal, status aktif, dan waktu ubah (khusus pemilik). */
function bentukBarang_(b, lengkap) {
  var o = {
    id: String(b.id),
    nama: String(b.nama),
    kategori: String(b.kategori || ''),
    satuan: String(b.satuan || ''),
    harga_jual: Number(b.harga_jual),
    stok: Number(b.stok),
    batas_minimum: Number(b.batas_minimum)
  };
  if (lengkap) {
    o.harga_modal = Number(b.harga_modal);
    o.aktif = benar_(b.aktif);
    o.diubah = teksWaktu_(b.diubah);
  }
  o.kode = kodeDari_(b.kode); // semua peran: pencarian kode persis dan scanner jalan di HP kasir
  return o;
}

/**
 * Aksi `ambilBarang`. Kasir dan pemilik: barang aktif tanpa harga modal.
 * data.semua === true (hanya pemilik): semua barang termasuk nonaktif, dengan harga modal.
 */
function ambilBarang_(data, peran) {
  var semua = !!(data && data.semua === true);
  if (semua && peran !== 'pemilik') return galat_('Tidak berhak');
  var t = bacaTabel_('Barang');
  var daftar = [];
  t.baris.forEach(function (b) {
    if (!b.id) return;
    if (!semua && !benar_(b.aktif)) return;
    daftar.push(bentukBarang_(b, semua));
  });
  return sukses_({ barang: daftar });
}

/**
 * Perbarui stok (dan `diubah`) beberapa baris Barang sekaligus. petaBaris = {nomorBaris: stokBaru}.
 * Pemanggil memegang LockService.
 */
function perbaruiStokBaris_(petaBaris, waktu) {
  var sh = tab_('Barang');
  var n = sh.getLastRow() - 1;
  if (n < 1) return;
  var cS = SKEMA.Barang.indexOf('stok') + 1;
  var cD = SKEMA.Barang.indexOf('diubah') + 1;
  var rS = sh.getRange(2, cS, n, 1);
  var rD = sh.getRange(2, cD, n, 1);
  var vS = rS.getValues();
  var vD = rD.getValues();
  Object.keys(petaBaris).forEach(function (baris) {
    vS[Number(baris) - 2][0] = petaBaris[baris];
    vD[Number(baris) - 2][0] = waktu;
  });
  rS.setValues(vS);
  rD.setValues(vD);
}

/**
 * Buang baris data yang memenuhi `hapus(barisObjek)`; header tetap. Mengembalikan jumlah baris dibuang.
 * Hanya untuk Sheet uji dan demo (bersihUji_, resetDemo_). Pemanggil memegang LockService.
 */
function kosongkanTab_(nama, hapus) {
  var sh = tab_(nama);
  var akhir = sh.getLastRow();
  if (akhir < 2) return 0;
  var lebar = SKEMA[nama].length;
  var nilai = sh.getRange(2, 1, akhir - 1, lebar).getValues();
  var pakai = [];
  nilai.forEach(function (r) {
    var obj = {};
    SKEMA[nama].forEach(function (k, i) { obj[k] = r[i]; });
    if (!hapus(obj)) pakai.push(r);
  });
  var dibuang = nilai.length - pakai.length;
  if (!dibuang) return 0;
  sh.getRange(2, 1, nilai.length, lebar).clearContent();
  if (pakai.length) sh.getRange(2, 1, pakai.length, lebar).setValues(pakai);
  return dibuang;
}

/** Sheet uji kembali ke keadaan "baru disalin dan setup dijalankan tanpa PIN awal": tanpa PIN, tanpa Kasir 1, tanpa barang. */
function ulangSetupUji_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return galat_('Server sibuk. Coba lagi.');
  try {
    setPengaturan_('hash_pin_pemilik', '');
    setPengaturan_('hash_pin_kasir', '');
    kosongkanTab_('Kasir', function (b) { return String(b.nama) === 'Kasir 1'; });
    kosongkanTab_('Barang', function () { return true; });
    var cache = CacheService.getScriptCache();
    cache.remove('salah_setup');
    cache.remove('tahan_setup');
    bersihkanPengguna_();
    SpreadsheetApp.flush();
    return sukses_({ kode: buatKodeSetup_(true) });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Pembaca rentang untuk tab Transaksi dan ItemTransaksi (M8: tab ini bisa berisi puluhan ribu baris, membaca semuanya
 * menjadi lambat). Hasilnya SAMA dengan membaca semuanya lalu menyaring, dengan syarat urutan yang dijamin penulisnya:
 *  1. Baris selalu ditambahkan di bawah, jadi urutan baris = urutan waktu TULIS.
 *  2. Waktu penjualan tidak lebih lama dari 72 jam sebelum waktu tulis (aturan penjualan antrean, Transaksi.gs).
 * Jadi dari bawah, begitu ketemu baris yang tanggalnya lebih lama dari (dari - MARGIN_URUT_HARI), semua baris di atasnya
 * ditulis lebih dulu dan tidak mungkin bertanggal di dalam rentang. Pembacaan dilakukan per potongan dari bawah.
 * Rentang jauh di belakang hanya berarti membaca lebih banyak baris (terburuk: semuanya, sama seperti dulu).
 */
var MARGIN_URUT_HARI = 4;

/**
 * Transaksi bertanggal (YYYY-MM-DD, zona Jakarta) di dalam [dari, sampai], bentuk sama dengan bacaTabel_('Transaksi').baris
 * (termasuk _baris), urutan baris Sheet. `idEkor` = id semua transaksi dari baris paling awal di rentang sampai baris terakhir
 * (dipakai bacaItemUntuk_ untuk tahu kapan berhenti).
 */
function bacaTransaksiRentang_(dari, sampai) {
  var sh = tab_('Transaksi');
  var kolom = SKEMA.Transaksi;
  var hasil = { kolom: kolom, baris: [], idEkor: {} };
  var n = sh.getLastRow() - 1;
  if (n < 1) return hasil;
  var iw = kolom.indexOf('waktu');
  var batasLama = geserTanggal_(dari, -MARGIN_URUT_HARI);
  var potongan = [];
  var akhir = n;
  var ukuran = 1000;
  var ketemu = false;
  while (akhir > 0 && !ketemu) {
    var mulai = Math.max(akhir - ukuran, 0);
    var v = sh.getRange(2 + mulai, 1, akhir - mulai, kolom.length).getValues();
    potongan.push({ mulai: mulai, v: v });
    for (var i = v.length - 1; i >= 0; i--) {
      var tgl = teksWaktu_(v[i][iw]).slice(0, 10);
      if (tgl !== '' && tgl < batasLama) { ketemu = true; break; }
    }
    akhir = mulai;
    ukuran = Math.min(ukuran * 2, 5000);
  }
  var awalRentang = -1; // indeks data (0-based) baris paling awal di dalam rentang
  for (var p = potongan.length - 1; p >= 0; p--) { // dari yang terlama ke terbaru
    var pot = potongan[p];
    for (var k = 0; k < pot.v.length; k++) {
      var t2 = teksWaktu_(pot.v[k][iw]).slice(0, 10);
      if (t2 === '' || t2 < dari || t2 > sampai) continue;
      var o = { _baris: 2 + pot.mulai + k };
      for (var j = 0; j < kolom.length; j++) o[kolom[j]] = pot.v[k][j];
      hasil.baris.push(o);
      if (awalRentang < 0) awalRentang = pot.mulai + k;
    }
  }
  if (awalRentang >= 0) {
    for (var p2 = 0; p2 < potongan.length; p2++) {
      var pt = potongan[p2];
      for (var m = 0; m < pt.v.length; m++) {
        if (pt.mulai + m >= awalRentang && String(pt.v[m][0]) !== '') hasil.idEkor[String(pt.v[m][0])] = true;
      }
    }
  }
  return hasil;
}

/**
 * Baris ItemTransaksi milik id transaksi di `idSet` (objek {id: nilai}), bentuk sama dengan
 * bacaTabel_('ItemTransaksi').baris. Item ditulis berurutan bersama transaksinya, jadi dibaca dari bawah per potongan dan
 * berhenti di baris pertama yang milik transaksi di luar `idEkor` (lihat bacaTransaksiRentang_). Tanpa idEkor, dibaca semua.
 */
function bacaItemUntuk_(idSet, idEkor) {
  var sh = tab_('ItemTransaksi');
  var kolom = SKEMA.ItemTransaksi;
  var hasil = { kolom: kolom, baris: [] };
  var ada = Object.prototype.hasOwnProperty;
  var n = sh.getLastRow() - 1;
  if (n < 1 || !Object.keys(idSet).length) return hasil;
  var akhir = n;
  var ukuran = 2000;
  var henti = false;
  var ditemukan = [];
  while (akhir > 0 && !henti) {
    var mulai = Math.max(akhir - ukuran, 0);
    var v = sh.getRange(2 + mulai, 1, akhir - mulai, kolom.length).getValues();
    for (var i = v.length - 1; i >= 0; i--) {
      var id = String(v[i][0]);
      if (id === '') continue;
      if (ada.call(idSet, id)) {
        var o = { _baris: 2 + mulai + i };
        for (var j = 0; j < kolom.length; j++) o[kolom[j]] = v[i][j];
        ditemukan.push(o);
      } else if (idEkor && !ada.call(idEkor, id)) {
        henti = true;
        break;
      }
    }
    akhir = mulai;
    ukuran = Math.min(ukuran * 2, 8000);
  }
  hasil.baris = ditemukan.reverse();
  return hasil;
}

// ===== Demo.gs =====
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

// ===== Impor.gs =====
/**
 * Impor CSV (M9.1). HP yang membaca dan memeriksa berkas; server hanya menerima baris yang sudah terurai (paling banyak 100
 * per permintaan), memeriksa ULANG semuanya, lalu menulis massal di bawah satu LockService.
 * Aksi `impor` (pemilik): data = {jenis: 'barang' | 'stok' | 'masuk', berkas, alasan? (stok), baris: [...]}.
 *   barang: {no, id, baru?, nama, kategori?, satuan, harga_jual, harga_modal, stok_awal?, batas_minimum?, aktif?, kode?: []}
 *   stok:   {no, id (id catatan), id_barang, stok_lama, stok_baru}
 *   masuk:  {no, id (id catatan), id_barang, jumlah, harga_modal?}
 * Jawaban: {hasil: [{no, status, alasan?, id?, stok?, ulang?}], ringkas: {baru, diperbarui, sama, bermasalah}}.
 * Satu baris buruk tidak menggagalkan baris lain. Idempoten: id barang dan id catatan yang sama tidak menggandakan apa pun.
 */
var MAKS_IMPOR_BARIS = 100;
var MAKS_IMPOR_DEMO = 20;
var MAKS_KODE_BARANG = 5;
var RE_KODE = /^[A-Za-z0-9._-]{3,40}$/;

/** Sel yang diawali = + - @ (atau tab/CR) bisa dibaca sebagai rumus oleh Sheets dan Excel. */
function awalanRumus_(t) {
  return /^[=+\-@\t\r]/.test(String(t));
}

function kunciNama_(n) {
  return String(n).replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Isi sel kode ("A|B") menjadi daftar. */
function kodeDari_(v) {
  var s = v === undefined || v === null ? '' : String(v);
  return s === '' ? [] : s.split('|').filter(function (x) { return x !== ''; });
}

function kosong_(v) {
  return v === undefined || v === null || v === '';
}

/** Periksa satu baris barang. Mengembalikan {galat} atau {nilai} (kolom opsional yang tidak diisi bernilai undefined). */
function periksaBarisBarang_(r) {
  var id = r.id;
  if (typeof id !== 'string' || !RE_UUID.test(id)) return { galat: 'Id baris tidak valid' };
  var nama = teks_(r.nama, 1, 100);
  if (nama === null) return { galat: 'Nama kosong atau lebih dari 100 huruf' };
  var satuan = teks_(r.satuan, 1, 20);
  if (satuan === null) return { galat: 'Satuan kosong atau lebih dari 20 huruf' };
  var kategori;
  if (!kosong_(r.kategori)) {
    kategori = teks_(r.kategori, 1, 40);
    if (kategori === null) return { galat: 'Kategori lebih dari 40 huruf' };
  }
  if (awalanRumus_(nama) || awalanRumus_(satuan) || (kategori !== undefined && awalanRumus_(kategori))) {
    return { galat: 'Isi sel diawali = + - atau @ (dianggap rumus)' };
  }
  if (!bulat_(r.harga_jual, 0, MAKS_UANG)) return { galat: 'Harga jual harus bilangan bulat rupiah' };
  if (!bulat_(r.harga_modal, 0, MAKS_UANG)) return { galat: 'Harga modal harus bilangan bulat rupiah' };
  var stokAwal = 0;
  if (!kosong_(r.stok_awal)) {
    if (!bulat_(r.stok_awal, 0, MAKS_STOK)) return { galat: 'Stok awal harus bilangan bulat 0 atau lebih' };
    stokAwal = r.stok_awal;
  }
  var batas;
  if (!kosong_(r.batas_minimum)) {
    if (!bulat_(r.batas_minimum, 0, MAKS_BATAS)) return { galat: 'Batas minimum harus bilangan bulat 0 atau lebih' };
    batas = r.batas_minimum;
  }
  var aktif;
  if (!kosong_(r.aktif)) {
    if (typeof r.aktif !== 'boolean') return { galat: 'Aktif harus ya atau tidak' };
    aktif = r.aktif;
  }
  var kode;
  if (!kosong_(r.kode) && !(Array.isArray(r.kode) && r.kode.length === 0)) {
    if (!Array.isArray(r.kode)) return { galat: 'Kode tidak valid' };
    if (r.kode.length > MAKS_KODE_BARANG) return { galat: 'Paling banyak ' + MAKS_KODE_BARANG + ' kode per barang' };
    kode = [];
    var lihat = {};
    for (var i = 0; i < r.kode.length; i++) {
      var k = r.kode[i];
      if (typeof k !== 'string') return { galat: 'Kode tidak valid' };
      if (awalanRumus_(k)) return { galat: 'Isi sel diawali = + - atau @ (dianggap rumus)' };
      if (!RE_KODE.test(k)) return { galat: 'Kode "' + k.slice(0, 20) + '" tidak sah (3 sampai 40 karakter: huruf, angka, titik, garis bawah, strip)' };
      if (lihat[k.toLowerCase()]) return { galat: 'Kode kembar dalam satu baris' };
      lihat[k.toLowerCase()] = true;
      kode.push(k);
    }
  }
  return { nilai: { id: id, nama: nama, kategori: kategori, satuan: satuan, harga_jual: r.harga_jual, harga_modal: r.harga_modal, stok_awal: stokAwal, batas_minimum: batas, aktif: aktif, kode: kode, baru: r.baru === true } };
}

function impor_(data, peran) {
  var jenis = data && data.jenis;
  if (jenis !== 'barang' && jenis !== 'stok' && jenis !== 'masuk') return galat_('Jenis impor tidak dikenal');
  var baris = data.baris;
  if (!Array.isArray(baris) || baris.length < 1) return galat_('Tidak ada baris untuk diimpor');
  if (baris.length > MAKS_IMPOR_BARIS) return galat_('Paling banyak ' + MAKS_IMPOR_BARIS + ' baris per permintaan');
  if (demoAktif_() && baris.length > MAKS_IMPOR_DEMO) {
    return galat_('Di demo paling banyak ' + MAKS_IMPOR_DEMO + ' baris per berkas', { kode: 'batasDemo' });
  }
  var berkas = typeof data.berkas === 'string' ? data.berkas.replace(/[\u0000-\u001f]/g, ' ').replace(/^[=+\-@\s]+/, '').trim().slice(0, 40) : '';
  var catatan = 'Impor CSV' + (berkas ? ': ' + berkas : '');
  var alasanStok = '';
  if (jenis === 'stok') {
    var a = teks_(data.alasan, 3, 100);
    if (a === null) return galat_('Isi alasan koreksi (3 sampai 100 huruf)', { kolom: 'alasan' });
    alasanStok = catatan + ' - ' + a;
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var K = SKEMA.Barang;
    var I = {};
    K.forEach(function (k, i) { I[k] = i; });
    var sh = tab_('Barang');
    var n = sh.getLastRow() - 1;
    var m = n >= 1 ? sh.getRange(2, 1, n, K.length).getValues() : [];
    var porId = {}, porNama = {}, porKode = {};
    m.forEach(function (b, i) {
      if (String(b[I.id]) === '') return;
      porId[String(b[I.id])] = i;
      porNama[kunciNama_(b[I.nama])] = i;
      kodeDari_(b[I.kode]).forEach(function (k) { porKode[k.toLowerCase()] = i; });
    });
    var ctx = { m: m, I: I, n: n, porId: porId, porNama: porNama, porKode: porKode, min: -1, maks: -1, cat: [], waktu: waktuIso_(), peran: peran, catatan: catatan, alasanStok: alasanStok, menipis: false, ada: {} };
    if (jenis !== 'barang') {
      var shM = tab_('BarangMasuk');
      var nM = shM.getLastRow() - 1;
      if (nM >= 1) shM.getRange(2, 1, nM, 1).getValues().forEach(function (v) { ctx.ada[String(v[0])] = true; });
    }

    var hasil = baris.map(function (r, i) {
      var no = r && typeof r.no === 'number' ? r.no : i + 1;
      var h;
      try {
        if (!r || typeof r !== 'object') h = { status: 'bermasalah', alasan: 'Baris tidak valid' };
        else if (jenis === 'barang') h = imporBarang_(r, ctx);
        else if (jenis === 'stok') h = imporStok_(r, ctx);
        else h = imporMasuk_(r, ctx);
      } catch (e) {
        h = { status: 'bermasalah', alasan: 'Baris tidak dapat diproses' };
      }
      h.no = no;
      return h;
    });

    // Tulis massal: satu blok untuk baris yang berubah (dari yang pertama sampai terakhir), satu blok untuk baris baru.
    if (ctx.min >= 0) {
      var akhirUbah = Math.min(ctx.maks, n - 1);
      if (akhirUbah >= ctx.min) sh.getRange(ctx.min + 2, 1, akhirUbah - ctx.min + 1, K.length).setValues(m.slice(ctx.min, akhirUbah + 1));
    }
    if (m.length > n) sh.getRange(n + 2, 1, m.length - n, K.length).setValues(m.slice(n));
    if (ctx.cat.length) {
      var shC = tab_('BarangMasuk');
      shC.getRange(shC.getLastRow() + 1, 1, ctx.cat.length, ctx.cat[0].length).setValues(ctx.cat);
    }

    var ringkas = { baru: 0, diperbarui: 0, sama: 0, bermasalah: 0 };
    hasil.forEach(function (h) { ringkas[h.status]++; });
    if (ringkas.baru || ringkas.diperbarui || ctx.cat.length) {
      bersihkanDashboard_();
      if (ctx.menipis) tandaiCekStok_();
    }
    // Log hanya memuat jumlah per status, tidak ada isi baris.
    catatLog_('impor', peran, jenis + ': baru ' + ringkas.baru + ', diperbarui ' + ringkas.diperbarui + ', sama ' + ringkas.sama + ', bermasalah ' + ringkas.bermasalah);
    SpreadsheetApp.flush();
    return sukses_({ hasil: hasil, ringkas: ringkas });
  } finally {
    lock.releaseLock();
  }
}

function tandaiUbah_(ctx, i) {
  if (ctx.min < 0 || i < ctx.min) ctx.min = i;
  if (i > ctx.maks) ctx.maks = i;
  var b = ctx.m[i];
  if (benar_(b[ctx.I.aktif]) && menipis_(b[ctx.I.stok], b[ctx.I.batas_minimum])) ctx.menipis = true;
}

function imporBarang_(r, ctx) {
  var p = periksaBarisBarang_(r);
  if (p.galat) return { status: 'bermasalah', alasan: p.galat };
  var v = p.nilai;
  var I = ctx.I;
  var idx = ctx.porId.hasOwnProperty(v.id) ? ctx.porId[v.id] : -1;
  var kn = kunciNama_(v.nama);
  if (ctx.porNama.hasOwnProperty(kn) && ctx.porNama[kn] !== idx) return { status: 'bermasalah', alasan: 'Nama sudah dipakai barang lain' };
  if (v.kode) {
    for (var i = 0; i < v.kode.length; i++) {
      var pk = ctx.porKode[v.kode[i].toLowerCase()];
      if (pk !== undefined && pk !== idx) return { status: 'bermasalah', alasan: 'Kode ' + v.kode[i] + ' dipakai barang "' + String(ctx.m[pk][I.nama]).slice(0, 40) + '"' };
    }
  }

  if (idx < 0) {
    var baris = [v.id, v.nama, v.kategori === undefined ? '' : v.kategori, v.satuan, v.harga_jual, v.harga_modal, v.stok_awal,
      v.batas_minimum === undefined ? 0 : v.batas_minimum, v.aktif === undefined ? true : v.aktif, ctx.waktu, ctx.waktu, v.kode ? v.kode.join('|') : ''];
    ctx.m.push(baris);
    idx = ctx.m.length - 1;
    ctx.porId[v.id] = idx;
    ctx.porNama[kn] = idx;
    (v.kode || []).forEach(function (k) { ctx.porKode[k.toLowerCase()] = idx; });
    if (v.stok_awal !== 0) ctx.cat.push([Utilities.getUuid(), ctx.waktu, v.id, v.nama, v.stok_awal, v.harga_modal, ctx.peran, 'awal', ctx.catatan, 0, v.stok_awal]);
    if (benar_(baris[I.aktif]) && menipis_(baris[I.stok], baris[I.batas_minimum])) ctx.menipis = true;
    return { status: 'baru', id: v.id, stok: v.stok_awal };
  }

  // Barang yang sudah ada: stok TIDAK berubah (stok_awal hanya untuk barang baru). Kolom opsional kosong = tidak diubah.
  var b = ctx.m[idx];
  var ubah = false;
  function setel(kolom, nilai, angka) {
    if (nilai === undefined) return;
    var lama = b[I[kolom]];
    var sama = angka ? Number(lama) === nilai : String(lama) === String(nilai);
    if (kolom === 'aktif') sama = benar_(lama) === nilai;
    if (sama) return;
    b[I[kolom]] = nilai;
    ubah = true;
  }
  if (v.kode !== undefined && v.kode.join('|') !== kodeDari_(b[I.kode]).join('|')) {
    kodeDari_(b[I.kode]).forEach(function (k) { if (ctx.porKode[k.toLowerCase()] === idx) delete ctx.porKode[k.toLowerCase()]; });
    b[I.kode] = v.kode.join('|');
    v.kode.forEach(function (k) { ctx.porKode[k.toLowerCase()] = idx; });
    ubah = true;
  }
  if (String(b[I.nama]) !== v.nama) delete ctx.porNama[kunciNama_(b[I.nama])];
  ctx.porNama[kn] = idx;
  setel('nama', v.nama);
  setel('kategori', v.kategori);
  setel('satuan', v.satuan);
  setel('harga_jual', v.harga_jual, true);
  setel('harga_modal', v.harga_modal, true);
  setel('batas_minimum', v.batas_minimum, true);
  setel('aktif', v.aktif);
  if (!ubah) return { status: v.baru ? 'baru' : 'sama', id: v.id, stok: Number(b[I.stok]), ulang: v.baru ? true : undefined };
  b[I.diubah] = ctx.waktu;
  tandaiUbah_(ctx, idx);
  return { status: 'diperbarui', id: v.id, stok: Number(b[I.stok]) };
}

function imporStok_(r, ctx) {
  var I = ctx.I;
  if (typeof r.id !== 'string' || !RE_UUID.test(r.id)) return { status: 'bermasalah', alasan: 'Id baris tidak valid' };
  if (typeof r.id_barang !== 'string') return { status: 'bermasalah', alasan: 'Barang tidak valid' };
  if (!bulat_(r.stok_baru, 0, MAKS_STOK) || !bulat_(r.stok_lama, -MAKS_STOK, MAKS_STOK)) return { status: 'bermasalah', alasan: 'Stok harus bilangan bulat 0 atau lebih' };
  var idx = ctx.porId.hasOwnProperty(r.id_barang) ? ctx.porId[r.id_barang] : -1;
  if (idx < 0) return { status: 'bermasalah', alasan: 'Barang tidak ditemukan' };
  var b = ctx.m[idx];
  var stok = Number(b[I.stok]);
  if (ctx.ada[r.id]) return { status: 'sama', id: r.id_barang, stok: stok, ulang: true };
  if (stok !== r.stok_lama) return { status: 'bermasalah', alasan: 'Stok sudah berubah jadi ' + stok + '. Muat ulang berkas lalu coba lagi', stok: stok };
  if (r.stok_baru === stok) return { status: 'sama', id: r.id_barang, stok: stok };
  b[I.stok] = r.stok_baru;
  b[I.diubah] = ctx.waktu;
  tandaiUbah_(ctx, idx);
  ctx.ada[r.id] = true;
  ctx.cat.push([r.id, ctx.waktu, String(b[I.id]), String(b[I.nama]), r.stok_baru - stok, Number(b[I.harga_modal]), ctx.peran, 'koreksi', ctx.alasanStok, stok, r.stok_baru]);
  return { status: 'diperbarui', id: r.id_barang, stok: r.stok_baru };
}

function imporMasuk_(r, ctx) {
  var I = ctx.I;
  if (typeof r.id !== 'string' || !RE_UUID.test(r.id)) return { status: 'bermasalah', alasan: 'Id baris tidak valid' };
  if (typeof r.id_barang !== 'string') return { status: 'bermasalah', alasan: 'Barang tidak valid' };
  if (!bulat_(r.jumlah, 1, MAKS_MASUK)) return { status: 'bermasalah', alasan: 'Jumlah harus bilangan bulat 1 atau lebih' };
  var modalBaru = null;
  if (!kosong_(r.harga_modal)) {
    if (!bulat_(r.harga_modal, 0, MAKS_UANG)) return { status: 'bermasalah', alasan: 'Harga modal harus bilangan bulat rupiah' };
    modalBaru = r.harga_modal;
  }
  var idx = ctx.porId.hasOwnProperty(r.id_barang) ? ctx.porId[r.id_barang] : -1;
  if (idx < 0) return { status: 'bermasalah', alasan: 'Barang tidak ditemukan' };
  var b = ctx.m[idx];
  var stok = Number(b[I.stok]);
  if (ctx.ada[r.id]) return { status: 'sama', id: r.id_barang, stok: stok, ulang: true };
  var stokBaru = stok + r.jumlah;
  if (stokBaru > MAKS_STOK) return { status: 'bermasalah', alasan: 'Stok terlalu besar' };
  var modal = modalBaru === null ? Number(b[I.harga_modal]) : modalBaru;
  b[I.stok] = stokBaru;
  b[I.harga_modal] = modal;
  b[I.diubah] = ctx.waktu;
  tandaiUbah_(ctx, idx);
  ctx.ada[r.id] = true;
  ctx.cat.push([r.id, ctx.waktu, String(b[I.id]), String(b[I.nama]), r.jumlah, modal, ctx.peran, 'masuk', ctx.catatan, stok, stokBaru]);
  return { status: 'diperbarui', id: r.id_barang, stok: stokBaru };
}

// ===== Kasir.gs =====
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

// ===== Kode.gs =====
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

// ===== KodeBarang.gs =====
/**
 * Kode barang (M9.2): satu barang boleh punya sampai MAKS_KODE_BARANG kode (barcode kemasan atau kode buatan sendiri),
 * disimpan di kolom `kode` tab Barang dipisah `|`. Satu kode hanya boleh milik satu barang (tanpa membedakan huruf besar kecil).
 * Aksi `kaitkanKode` (pemilik dan kasir) dan `lepasKode` (pemilik). Keduanya idempoten dan memakai LockService.
 */

/** Rapikan satu kode dari HP. Mengembalikan {kode} atau {galat}. */
function periksaKode_(v) {
  if (typeof v !== 'string') return { galat: 'Kode tidak valid' };
  var k = v.trim();
  if (awalanRumus_(k)) return { galat: 'Kode tidak boleh diawali = + - atau @' };
  if (!RE_KODE.test(k)) return { galat: 'Kode tidak sah (3 sampai 40 karakter: huruf, angka, titik, garis bawah, strip)' };
  return { kode: k };
}

/** Daftar kode untuk barang baru: {kode: [...]} atau {galat}. Kosong/undefined = tanpa kode. */
function periksaDaftarKode_(v) {
  if (v === undefined || v === null) return { kode: [] };
  if (!Array.isArray(v)) return { galat: 'Kode tidak valid' };
  if (v.length > MAKS_KODE_BARANG) return { galat: 'Paling banyak ' + MAKS_KODE_BARANG + ' kode per barang' };
  var hasil = [], lihat = {};
  for (var i = 0; i < v.length; i++) {
    var p = periksaKode_(v[i]);
    if (p.galat) return p;
    if (lihat[p.kode.toLowerCase()]) return { galat: 'Kode kembar dalam satu barang' };
    lihat[p.kode.toLowerCase()] = true;
    hasil.push(p.kode);
  }
  return { kode: hasil };
}

/** Pemilik sebuah kode (baris Barang) selain `kecualiId`, atau null. `baris` = hasil bacaTabel_('Barang').baris. */
function pemilikKode_(baris, kode, kecualiId) {
  var k = kode.toLowerCase();
  for (var i = 0; i < baris.length; i++) {
    if (String(baris[i].id) === '' || String(baris[i].id) === kecualiId) continue;
    var d = kodeDari_(baris[i].kode);
    for (var j = 0; j < d.length; j++) if (d[j].toLowerCase() === k) return baris[i];
  }
  return null;
}

function tulisKode_(b, daftar, waktu) {
  var sh = tab_('Barang');
  sh.getRange(b._baris, SKEMA.Barang.indexOf('kode') + 1).setNumberFormat('@').setValue(daftar.join('|'));
  sh.getRange(b._baris, SKEMA.Barang.indexOf('diubah') + 1).setValue(waktu);
}

function bentukSetelahKode_(b, daftar, waktu, peran) {
  var o = {};
  for (var k in b) if (b.hasOwnProperty(k)) o[k] = b[k];
  o.kode = daftar.join('|');
  o.diubah = waktu;
  return bentukBarang_(o, peran === 'pemilik');
}

/** Aksi `kaitkanKode`: data = {id_barang, kode}. Hanya menambah; kode lain barang itu tidak disentuh. */
function kaitkanKode_(data, peran) {
  if (typeof data.id_barang !== 'string' || data.id_barang === '') return galat_('Barang tidak valid');
  var p = periksaKode_(data.kode);
  if (p.galat) return galat_(p.galat, { kolom: 'kode' });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var baris = bacaTabel_('Barang').baris;
    var b = null;
    for (var i = 0; i < baris.length; i++) if (String(baris[i].id) === data.id_barang) { b = baris[i]; break; }
    if (!b) return galat_('Barang tidak ditemukan');
    if (peran !== 'pemilik' && !benar_(b.aktif)) return galat_('Barang tidak aktif');
    var ada = kodeDari_(b.kode);
    var kunci = p.kode.toLowerCase();
    for (var j = 0; j < ada.length; j++) {
      if (ada[j].toLowerCase() === kunci) return sukses_({ barang: bentukSetelahKode_(b, ada, teksWaktu_(b.diubah), peran), ulang: true });
    }
    var lain = pemilikKode_(baris, p.kode, String(b.id));
    if (lain) return galat_('Kode ini sudah dipakai barang "' + String(lain.nama) + '"', { kode: 'bentrok', pemilik: String(lain.nama) });
    if (ada.length >= MAKS_KODE_BARANG) return galat_('Satu barang paling banyak ' + MAKS_KODE_BARANG + ' kode', { kode: 'penuh' });
    ada.push(p.kode);
    var waktu = waktuIso_();
    tulisKode_(b, ada, waktu);
    bersihkanDashboard_();
    catatLog_('kaitkanKode', peran, String(b.nama) + ' + ' + p.kode);
    SpreadsheetApp.flush();
    return sukses_({ barang: bentukSetelahKode_(b, ada, waktu, peran), ulang: false });
  } finally {
    lock.releaseLock();
  }
}

/** Aksi `lepasKode` (pemilik): data = {id_barang, kode}. Kode yang memang tidak ada dianggap berhasil. */
function lepasKode_(data, peran) {
  if (typeof data.id_barang !== 'string' || data.id_barang === '') return galat_('Barang tidak valid');
  if (typeof data.kode !== 'string' || data.kode.trim() === '' || data.kode.length > 40) return galat_('Kode tidak valid', { kolom: 'kode' });
  var kunci = data.kode.trim().toLowerCase();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var baris = bacaTabel_('Barang').baris;
    var b = null;
    for (var i = 0; i < baris.length; i++) if (String(baris[i].id) === data.id_barang) { b = baris[i]; break; }
    if (!b) return galat_('Barang tidak ditemukan');
    var ada = kodeDari_(b.kode);
    var sisa = ada.filter(function (k) { return k.toLowerCase() !== kunci; });
    if (sisa.length === ada.length) return sukses_({ barang: bentukSetelahKode_(b, ada, teksWaktu_(b.diubah), peran), ulang: true });
    var waktu = waktuIso_();
    tulisKode_(b, sisa, waktu);
    bersihkanDashboard_();
    catatLog_('lepasKode', peran, String(b.nama) + ' - ' + ada.filter(function (k) { return k.toLowerCase() === kunci; })[0]);
    SpreadsheetApp.flush();
    return sukses_({ barang: bentukSetelahKode_(b, sisa, waktu, peran), ulang: false });
  } finally {
    lock.releaseLock();
  }
}

var HURUF_KODE_BUATAN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // tanpa 0 O 1 I supaya tidak tertukar saat dibaca mata atau dicetak buram
var AWALAN_KODE_BUATAN = 'ITG-';
var MAKS_BUAT_KODE = 100;

function kodeBuatanBaru_(dipakai) {
  for (var coba = 0; coba < 50; coba++) {
    var k = AWALAN_KODE_BUATAN;
    for (var i = 0; i < 6; i++) k += HURUF_KODE_BUATAN.charAt(Math.floor(Math.random() * HURUF_KODE_BUATAN.length));
    if (!dipakai[k.toLowerCase()]) return k;
  }
  throw new Error('Gagal membuat kode unik');
}

/**
 * Aksi `buatKode` (pemilik): data = {id_barang: [..]} (maksimal MAKS_BUAT_KODE). Barang yang belum punya kode sama sekali diberi
 * satu kode buatan `ITG-xxxxxx` yang unik; barang yang sudah punya kode mengembalikan kodenya (kode buatan didahulukan), tanpa
 * menulis apa pun. Idempoten: memanggil lagi mengembalikan kode yang sama. Satu kali baca, satu kali tulis kolom `kode`.
 * Jawaban: {hasil: [{id, kode, baru}], barang: [barang yang berubah]}.
 */
function buatKode_(data, peran) {
  var ids = data && data.id_barang;
  if (!Array.isArray(ids) || !ids.length) return galat_('Pilih barang dulu');
  if (ids.length > MAKS_BUAT_KODE) return galat_('Paling banyak ' + MAKS_BUAT_KODE + ' barang per permintaan');
  for (var a = 0; a < ids.length; a++) if (typeof ids[a] !== 'string' || ids[a] === '') return galat_('Barang tidak valid');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var baris = bacaTabel_('Barang').baris;
    var peta = {}, dipakai = {};
    for (var i = 0; i < baris.length; i++) {
      if (String(baris[i].id) === '') continue;
      peta[String(baris[i].id)] = baris[i];
      kodeDari_(baris[i].kode).forEach(function (k) { dipakai[k.toLowerCase()] = true; });
    }
    var hasil = [], berubah = [], lihat = {};
    var waktu = waktuIso_();
    for (var j = 0; j < ids.length; j++) {
      var id = ids[j];
      if (lihat[id]) continue;
      lihat[id] = true;
      var b = peta[id];
      if (!b) return galat_('Barang tidak ditemukan');
      var ada = kodeDari_(b.kode);
      if (ada.length) {
        var buatan = ada.filter(function (k) { return k.indexOf(AWALAN_KODE_BUATAN) === 0; })[0];
        hasil.push({ id: id, kode: buatan || ada[0], baru: false });
        continue;
      }
      var k = kodeBuatanBaru_(dipakai);
      dipakai[k.toLowerCase()] = true;
      b.kode = k;
      b.diubah = waktu;
      berubah.push(b);
      hasil.push({ id: id, kode: k, baru: true });
    }
    if (berubah.length) {
      var sh = tab_('Barang');
      var kolomKode = SKEMA.Barang.indexOf('kode') + 1;
      var kolomUbah = SKEMA.Barang.indexOf('diubah') + 1;
      var awal = 2, akhir = sh.getLastRow();
      var semuaKode = sh.getRange(awal, kolomKode, akhir - 1, 1).getValues();
      var semuaUbah = sh.getRange(awal, kolomUbah, akhir - 1, 1).getValues();
      berubah.forEach(function (x) { semuaKode[x._baris - awal][0] = x.kode; semuaUbah[x._baris - awal][0] = x.diubah; });
      sh.getRange(awal, kolomKode, akhir - 1, 1).setNumberFormat('@').setValues(semuaKode);
      sh.getRange(awal, kolomUbah, akhir - 1, 1).setValues(semuaUbah);
      bersihkanDashboard_();
      catatLog_('buatKode', peran, berubah.length + ' kode dibuat, mulai dari ' + String(berubah[0].nama));
      SpreadsheetApp.flush();
    }
    return sukses_({
      hasil: hasil,
      barang: berubah.map(function (x) { return bentukBarang_(x, true); })
    });
  } finally {
    lock.releaseLock();
  }
}

// ===== Laporan.gs =====
/** Ringkasan penjualan. Dipakai laporan harian (M4) dan dashboard (M5). Uang selalu bilangan bulat rupiah. */

/** Kunci pengelompokan per kasir: akun baru per id; data lama (tanpa id) dipisah "pemilik" dan "lama". */
function kunciKasir_(t) {
  if (t.id_kasir) return String(t.id_kasir);
  return String(t.kasir) === 'pemilik' ? 'pemilik' : 'lama';
}

function tambahKasir_(peta, t) {
  var k = kunciKasir_(t);
  var o = peta[k] || (peta[k] = { nama: labelKasir_(t), jumlah: 0, omzet: 0, tunai: 0, qris: 0 });
  var tot = Number(t.total);
  o.jumlah += 1;
  o.omzet += tot;
  if (metodeTransaksi_(t) === 'qris') o.qris += tot;
  else o.tunai += tot;
}

function daftarKasirRingkas_(peta) {
  var l = Object.keys(peta).map(function (k) { return peta[k]; });
  l.sort(function (a, b) { return b.omzet - a.omzet || (a.nama < b.nama ? -1 : 1); });
  return l;
}

function teksSelisih_(n) {
  return n === 0 ? 'pas' : n > 0 ? 'lebih ' + rupiah_(n) : 'kurang ' + rupiah_(-n);
}

function sejakTeks_(iso) {
  return iso.slice(8, 10) + '/' + iso.slice(5, 7) + ' ' + iso.slice(11, 13) + '.' + iso.slice(14, 16);
}

function menipis_(stok, batas) {
  return Number(batas) > 0 && Number(stok) <= Number(batas);
}

/**
 * Ringkasan satu hari (tanggal 'YYYY-MM-DD', zona Jakarta). Transaksi batal tidak dihitung ke omzet dan untung.
 * Untung = (harga jual - harga modal saat transaksi) x jumlah, dari ItemTransaksi.
 */
function ringkasHari_(tanggal) {
  var rentang = bacaTransaksiRentang_(tanggal, tanggal);
  var transaksi = rentang.baris.filter(function (t) {
    return t.id && teksWaktu_(t.waktu).indexOf(tanggal) === 0;
  });
  var selesai = {};
  var omzet = 0;
  var batal = 0;
  var tunai = 0;
  var qris = 0;
  var perKasir = {};
  var luring = 0;
  transaksi.forEach(function (t) {
    if (String(t.status) === 'batal') { batal++; return; }
    selesai[String(t.id)] = true;
    if (sumberTransaksi_(t) === 'luring') luring++;
    omzet += Number(t.total);
    if (metodeTransaksi_(t) === 'qris') qris += Number(t.total);
    else tunai += Number(t.total);
    tambahKasir_(perKasir, t);
  });
  var jumlah = Object.keys(selesai).length;

  var untung = 0;
  var perBarang = {};
  if (jumlah) {
    bacaItemUntuk_(selesai, rentang.idEkor).baris.forEach(function (x) {
      if (!selesai[String(x.id_transaksi)]) return;
      var q = Number(x.jumlah);
      untung += (Number(x.harga_jual) - Number(x.harga_modal)) * q;
      var k = String(x.id_barang);
      if (!perBarang[k]) perBarang[k] = { nama: String(x.nama_barang), jumlah: 0, omzet: 0 };
      perBarang[k].jumlah += q;
      perBarang[k].omzet += Number(x.harga_jual) * q;
    });
  }
  var terlaris = Object.keys(perBarang).map(function (k) { return perBarang[k]; });
  terlaris.sort(function (a, b) { return b.jumlah - a.jumlah || b.omzet - a.omzet || (a.nama < b.nama ? -1 : 1); });

  return {
    tanggal: tanggal, omzet: omzet, untung: untung, jumlah: jumlah, batal: batal, terlaris: terlaris.slice(0, 5),
    tunai: tunai, qris: qris, luring: luring, perKasir: daftarKasirRingkas_(perKasir), shift: ringkasShift_(tanggal)
  };
}

/** Barang aktif yang menipis (stok <= batas minimum, batas > 0). Batas 0 berarti tanpa peringatan. */
function daftarMenipis_() {
  return bacaTabel_('Barang').baris
    .filter(function (b) { return b.id && benar_(b.aktif) && menipis_(b.stok, b.batas_minimum); })
    .map(function (b) {
      return { id: String(b.id), nama: String(b.nama), satuan: String(b.satuan || ''), stok: Number(b.stok), batas: Number(b.batas_minimum) };
    });
}

function rupiah_(n) {
  var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-Rp' : 'Rp') + s;
}

function esc_(t) {
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function tanggalIndonesia_(tanggal) {
  return tanggal.slice(8, 10) + '/' + tanggal.slice(5, 7) + '/' + tanggal.slice(0, 4);
}

/** Isi email laporan harian: {subjek, teks, html}. */
function susunLaporan_(namaUsaha, r, menipis) {
  var tgl = tanggalIndonesia_(r.tanggal);
  var teks = ['Laporan harian ' + namaUsaha + ' - ' + tgl, '',
    'Omzet: ' + rupiah_(r.omzet), 'Untung: ' + rupiah_(r.untung),
    'Transaksi: ' + r.jumlah + (r.batal ? ' (' + r.batal + ' dibatalkan, tidak dihitung)' : ''),
    'Tunai: ' + rupiah_(r.tunai) + ' · QRIS: ' + rupiah_(r.qris)];
  if (r.luring) teks.push('Dicatat saat HP offline: ' + r.luring + ' transaksi (stok bisa minus, cek di Barang)');
  teks.push('');
  if (r.perKasir.length) {
    teks.push('Per kasir:');
    r.perKasir.forEach(function (k) { teks.push('- ' + k.nama + ': ' + k.jumlah + ' transaksi, ' + rupiah_(k.omzet) + ' (tunai ' + rupiah_(k.tunai) + ', QRIS ' + rupiah_(k.qris) + ')'); });
    teks.push('');
  }
  if (r.shift.ditutup.length || r.shift.belumDitutup.length) {
    teks.push('Shift:');
    r.shift.ditutup.forEach(function (s) { teks.push('- ' + s.nama + ' ditutup: laci ' + teksSelisih_(s.selisih) + (s.catatan ? ' (' + s.catatan + ')' : '')); });
    r.shift.belumDitutup.forEach(function (s) { teks.push('- ' + s.nama + ' BELUM ditutup (sejak ' + sejakTeks_(s.sejak) + ')'); });
    teks.push('');
  }
  if (r.terlaris.length) {
    teks.push('Barang terlaris:');
    r.terlaris.forEach(function (b, i) { teks.push((i + 1) + '. ' + b.nama + ' - ' + b.jumlah + ' terjual'); });
  } else {
    teks.push('Belum ada penjualan hari ini.');
  }
  if (menipis.length) {
    teks.push('', 'Stok menipis:');
    menipis.forEach(function (b) { teks.push('- ' + b.nama + ': sisa ' + b.stok + ' ' + b.satuan + ' (batas ' + b.batas + ')'); });
  }
  teks.push('', 'Dikirim otomatis oleh Itungin.');

  var baris = function (label, nilai) {
    return '<tr><td style="padding:6px 12px 6px 0;color:#4a5266">' + label + '</td><td style="padding:6px 0;font-weight:bold;text-align:right">' + nilai + '</td></tr>';
  };
  var html = '<div style="font-family:Arial,sans-serif;max-width:480px;color:#070a12">' +
    '<h2 style="margin:0 0 4px">Laporan harian</h2><p style="margin:0 0 16px;color:#4a5266">' + esc_(namaUsaha) + ' · ' + tgl + '</p>' +
    '<table style="border-collapse:collapse;width:100%">' + baris('Omzet', rupiah_(r.omzet)) + baris('Untung', rupiah_(r.untung)) +
    baris('Transaksi', String(r.jumlah)) + (r.batal ? baris('Dibatalkan (tidak dihitung)', String(r.batal)) : '') + '</table>';
  html += '<table style="border-collapse:collapse;width:100%;margin-top:4px">' + baris('Tunai', rupiah_(r.tunai)) + baris('QRIS', rupiah_(r.qris)) + (r.luring ? baris('Dicatat saat HP offline', r.luring + ' transaksi') : '') + '</table>';
  if (r.perKasir.length) {
    html += '<h3 style="margin:20px 0 6px">Per kasir</h3><ul style="margin:0;padding-left:20px">' +
      r.perKasir.map(function (k) { return '<li>' + esc_(k.nama) + ': ' + k.jumlah + ' transaksi, ' + rupiah_(k.omzet) + ' (tunai ' + rupiah_(k.tunai) + ', QRIS ' + rupiah_(k.qris) + ')</li>'; }).join('') + '</ul>';
  }
  if (r.shift.ditutup.length || r.shift.belumDitutup.length) {
    html += '<h3 style="margin:20px 0 6px">Shift</h3><ul style="margin:0;padding-left:20px">' +
      r.shift.ditutup.map(function (s) { return '<li>' + esc_(s.nama) + ' ditutup: laci ' + teksSelisih_(s.selisih) + (s.catatan ? ' (' + esc_(s.catatan) + ')' : '') + '</li>'; }).join('') +
      r.shift.belumDitutup.map(function (s) { return '<li><b>' + esc_(s.nama) + ' BELUM ditutup</b> (sejak ' + sejakTeks_(s.sejak) + ')</li>'; }).join('') + '</ul>';
  }
  if (r.terlaris.length) {
    html += '<h3 style="margin:20px 0 6px">Barang terlaris</h3><ol style="margin:0;padding-left:20px">' +
      r.terlaris.map(function (b) { return '<li>' + esc_(b.nama) + ' — ' + b.jumlah + ' terjual</li>'; }).join('') + '</ol>';
  } else {
    html += '<p style="margin-top:20px;color:#4a5266">Belum ada penjualan hari ini.</p>';
  }
  if (menipis.length) {
    html += '<h3 style="margin:20px 0 6px">Stok menipis</h3><ul style="margin:0;padding-left:20px">' +
      menipis.map(function (b) { return '<li>' + esc_(b.nama) + ': sisa ' + b.stok + ' ' + esc_(b.satuan) + ' (batas ' + b.batas + ')</li>'; }).join('') + '</ul>';
  }
  html += '<p style="margin-top:24px;font-size:12px;color:#4a5266">Dikirim otomatis oleh Itungin.</p></div>';
  return { subjek: 'Laporan harian ' + namaUsaha + ' - ' + tgl, teks: teks.join('\n'), html: html };
}

/** Isi email peringatan stok: {subjek, teks, html}. */
function susunPeringatan_(namaUsaha, daftar) {
  var teks = [namaUsaha + ': ' + daftar.length + ' barang hampir habis', ''];
  daftar.forEach(function (b) { teks.push('- ' + b.nama + ': sisa ' + b.stok + ' ' + b.satuan + ' (batas ' + b.batas + ')'); });
  teks.push('', 'Satu barang hanya diingatkan satu kali per hari.', 'Dikirim otomatis oleh Itungin.');
  var html = '<div style="font-family:Arial,sans-serif;max-width:480px;color:#070a12"><h2 style="margin:0 0 8px">Stok menipis</h2>' +
    '<p style="margin:0 0 12px;color:#4a5266">' + esc_(namaUsaha) + '</p><ul style="margin:0;padding-left:20px">' +
    daftar.map(function (b) { return '<li>' + esc_(b.nama) + ': sisa <b>' + b.stok + '</b> ' + esc_(b.satuan) + ' (batas ' + b.batas + ')</li>'; }).join('') +
    '</ul><p style="margin-top:20px;font-size:12px;color:#4a5266">Satu barang hanya diingatkan satu kali per hari. Dikirim otomatis oleh Itungin.</p></div>';
  return { subjek: 'Stok menipis: ' + daftar.length + ' barang - ' + namaUsaha, teks: teks.join('\n'), html: html };
}

// ---- Dashboard (M5) ----

var HARI_DASHBOARD = 30;
var DETIK_CACHE_DASHBOARD = 30;
var MAKS_MENIPIS_DASHBOARD = 50;

/** Geser tanggal 'YYYY-MM-DD' sebanyak n hari (tanpa zona waktu, murni kalender). */
function geserTanggal_(tanggal, n) {
  var d = new Date(Date.UTC(parseInt(tanggal.slice(0, 4), 10), parseInt(tanggal.slice(5, 7), 10) - 1, parseInt(tanggal.slice(8, 10), 10) + n));
  return d.toISOString().slice(0, 10);
}

/**
 * Bersihkan cache dashboard. Dipanggil setiap ada penulisan yang mengubah angkanya: transaksi baru, pembatalan,
 * barang masuk, dan perubahan barang. Pemanggil memegang LockService.
 * Penanda waktu `dash_inv` menjaga dari balapan: entri cache yang MULAI dihitung sebelum pembersihan dianggap basi
 * walau baru disimpan sesudahnya.
 */
function bersihkanDashboard_() {
  var c = CacheService.getScriptCache();
  c.put('dash_inv', String(sekarang_().getTime()), 600);
  c.remove('dash');
}

function dashboardDariCache_() {
  var c = CacheService.getScriptCache();
  var isi = c.get('dash');
  if (!isi) return null;
  try {
    var o = JSON.parse(isi);
    if (o.mulaiMs <= Number(c.get('dash_inv') || 0)) return null;
    return o.payload;
  } catch (e) {
    return null;
  }
}

/** Aksi `dashboard` (pemilik). data = {segar?: true} untuk melewati cache. */
function dashboard_(data) {
  if (!(data && data.segar === true)) {
    var cache = dashboardDariCache_();
    if (cache) return sukses_(cache);
  }
  var mulai = sekarang_().getTime();
  var payload = hitungDashboard_();
  try {
    CacheService.getScriptCache().put('dash', JSON.stringify({ mulaiMs: mulai, payload: payload }), DETIK_CACHE_DASHBOARD);
  } catch (e) { /* cache gagal bukan masalah: jawaban tetap benar */ }
  return sukses_(payload);
}

/**
 * Satu kali baca Transaksi, ItemTransaksi, dan Barang. Hari dan jam diambil dari teks waktu Jakarta di Sheet.
 * Transaksi batal tidak dihitung. Untung = (harga jual - harga modal saat transaksi) x jumlah.
 * Indeks hari 0..29 (29 = hari ini). Periode 7 = indeks 23..29, periode 30 = semua.
 */
function hitungDashboard_() {
  var hari = hariIni_();
  var n = HARI_DASHBOARD;
  var tanggal = [];
  var indeks = {};
  for (var i = 0; i < n; i++) {
    var t = geserTanggal_(hari, i - (n - 1));
    tanggal.push(t);
    indeks[t] = i;
  }
  var omzet = [], untung = [], jumlah = [], tanpaModal = [], tunaiHari = [], qrisHari = [];
  var perKasirHariIni = {};
  for (var k = 0; k < n; k++) { omzet.push(0); untung.push(0); jumlah.push(0); tanpaModal.push(false); tunaiHari.push(0); qrisHari.push(0); }
  var jam7 = [], jam30 = [];
  for (var h = 0; h < 24; h++) { jam7.push(0); jam30.push(0); }

  var idHari = {};
  var rentang = bacaTransaksiRentang_(tanggal[0], tanggal[n - 1]);
  rentang.baris.forEach(function (tr) {
    if (!tr.id || String(tr.status) === 'batal') return;
    var w = teksWaktu_(tr.waktu);
    var idx = indeks[w.slice(0, 10)];
    if (idx === undefined) return;
    idHari[String(tr.id)] = idx;
    omzet[idx] += Number(tr.total);
    jumlah[idx] += 1;
    if (metodeTransaksi_(tr) === 'qris') qrisHari[idx] += Number(tr.total);
    else tunaiHari[idx] += Number(tr.total);
    if (idx === n - 1) tambahKasir_(perKasirHariIni, tr);
    var jam = parseInt(w.slice(11, 13), 10);
    if (jam >= 0 && jam <= 23) {
      jam30[jam] += 1;
      if (idx >= n - 7) jam7[jam] += 1;
    }
  });

  var barang7 = {}, barang30 = {};
  if (Object.keys(idHari).length) {
    bacaItemUntuk_(idHari, rentang.idEkor).baris.forEach(function (x) {
      var idx = idHari[String(x.id_transaksi)];
      if (idx === undefined) return;
      var q = Number(x.jumlah);
      var jual = Number(x.harga_jual);
      var modal = Number(x.harga_modal);
      untung[idx] += (jual - modal) * q;
      if (modal === 0) tanpaModal[idx] = true;
      var kunci = String(x.id_barang);
      [barang30].concat(idx >= n - 7 ? [barang7] : []).forEach(function (peta) {
        if (!peta[kunci]) peta[kunci] = { nama: String(x.nama_barang), jumlah: 0, omzet: 0 };
        peta[kunci].jumlah += q;
        peta[kunci].omzet += jual * q;
      });
    });
  }
  var top = function (peta) {
    var l = Object.keys(peta).map(function (k2) { return peta[k2]; });
    l.sort(function (a, b) { return b.jumlah - a.jumlah || b.omzet - a.omzet || (a.nama < b.nama ? -1 : 1); });
    return l.slice(0, 5);
  };

  var menipis = [];
  bacaTabel_('Barang').baris.forEach(function (b) {
    if (!b.id || !benar_(b.aktif)) return;
    var stok = Number(b.stok);
    var habis = stok <= 0;
    if (!habis && !menipis_(stok, b.batas_minimum)) return;
    menipis.push({ id: String(b.id), nama: String(b.nama), satuan: String(b.satuan || ''), stok: stok, batas: Number(b.batas_minimum), status: habis ? 'habis' : 'menipis' });
  });
  menipis.sort(function (a, b) { return (a.status === b.status ? 0 : a.status === 'habis' ? -1 : 1) || a.stok - b.stok || (a.nama < b.nama ? -1 : 1); });
  var jumlahMenipis = menipis.length;

  var ringkas = function (i2) { return { omzet: omzet[i2], untung: untung[i2], jumlah: jumlah[i2], tanpaModal: tanpaModal[i2], tunai: tunaiHari[i2], qris: qrisHari[i2] }; };
  return {
    dibuat: waktuIso_(),
    hari: hari,
    tanggal: tanggal,
    omzetHarian: omzet,
    hariIni: ringkas(n - 1),
    kemarin: ringkas(n - 2),
    terlaris: { p7: top(barang7), p30: top(barang30) },
    jam: { p7: jam7, p30: jam30 },
    menipis: menipis.slice(0, MAKS_MENIPIS_DASHBOARD),
    jumlahMenipis: jumlahMenipis,
    perKasirHariIni: daftarKasirRingkas_(perKasirHariIni),
    shift: ringkasShift_(hari)
  };
}

// ===== Menu.gs =====
/**
 * Menu "Itungin" di Google Sheet, supaya pemilik yang memasang sendiri (Make a copy) tidak perlu membuka editor skrip.
 * onOpen adalah pemicu sederhana: hanya membuat menu. Pekerjaannya baru jalan (dan meminta izin) saat item dipilih.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Itungin')
    .addItem('1. Siapkan pemasangan (tampilkan kode setup)', 'menuSiapkan')
    .addItem('Tentang (versi)', 'menuVersi')
    .addToUi();
}

/**
 * Status pemasangan untuk menu: {dipasang, kode?}. Menjalankan `setup` (aman diulang), lalu bila PIN pemilik belum ada,
 * membuat kode setup baru (kode lama tidak berlaku lagi).
 */
function infoPasang_() {
  setup();
  if (ambilPengaturan_().hash_pin_pemilik) return { dipasang: true };
  return { dipasang: false, kode: siapkanSetup() };
}

function menuSiapkan() {
  var ui = SpreadsheetApp.getUi();
  var info = infoPasang_();
  if (info.dipasang) {
    ui.alert('Itungin sudah dipasang', 'PIN pemilik sudah ada, jadi tidak ada kode setup baru. Bila lupa PIN pemilik, lihat panduan.', ui.ButtonSet.OK);
    return;
  }
  ui.alert(
    'Kode setup Itungin',
    'Kode setup: ' + info.kode + '\n\nLangkah berikutnya: Deploy skrip ini sebagai web app, pasang aplikasinya, lalu buka halaman Setup dan isi kode ini. ' +
      'Kode hanya berlaku sekali dan hilang setelah dipakai (lihat panduan pasang mandiri).',
    ui.ButtonSet.OK
  );
}

function menuVersi() {
  SpreadsheetApp.getUi().alert('Itungin', 'Versi skrip: ' + VERSI_SKRIP + '\nDibuat oleh Vixel Creative (lisensi MIT).', SpreadsheetApp.getUi().ButtonSet.OK);
}

// ===== Otomasi.gs =====
/**
 * Otomasi: satu pemicu waktu (tiap 15 menit) yang mengerjakan peringatan stok, laporan harian, dan cadangan mingguan.
 * Tidak ada fungsi di sini yang bisa dipanggil dari web, kecuali `cadangkan` (aksi pemilik) di Pengaturan.gs.
 *
 * Aturan: pemicu harus selesai cepat bila tidak ada yang jatuh tempo, dan tidak menulis ke Log bila tidak ada
 * yang dikirim atau dicadangkan. Alamat email tidak pernah ditulis ke Log.
 */

var NAMA_PEMICU = 'pemicuBerkala';
var MENIT_PEMICU = 15;
var KUNCI_CEK_STOK = 'perlu_cek_stok';
var JAM_LAPORAN_BAWAAN = '21:00';
var NAMA_FOLDER_CADANGAN = 'Cadangan Itungin';
var AWALAN_CADANGAN = 'Cadangan - ';
var SALINAN_DIPERTAHANKAN = 8;
var HARI_ANTAR_CADANGAN = 7;
var MAKS_PERCOBAAN = 4;
var MAKS_DIPERINGATKAN = 200;
var RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
var RE_JAM = /^([01]\d|2[0-3]):[0-5]\d$/;

function emailSah_(v) {
  var e = String(v || '').trim();
  return e && e.length <= 100 && RE_EMAIL.test(e) ? e : '';
}

function menitDariJam_(jam) {
  return parseInt(jam.slice(0, 2), 10) * 60 + parseInt(jam.slice(3, 5), 10);
}

/** Dipanggil transaksi atau koreksi stok bila ada barang yang kini menipis. Murah: satu properti. */
function tandaiCekStok_() {
  PropertiesService.getScriptProperties().setProperty(KUNCI_CEK_STOK, '1');
}

/** Hitung percobaan per jenis per hari supaya kegagalan berulang tidak menumpuk (email, Drive, kuota). */
function bolehCoba_(jenis, hari) {
  var props = PropertiesService.getScriptProperties();
  var kunci = 'coba_' + jenis;
  var nilai = String(props.getProperty(kunci) || '').split(':');
  var n = nilai[0] === hari ? parseInt(nilai[1], 10) || 0 : 0;
  if (n >= MAKS_PERCOBAAN) return false;
  props.setProperty(kunci, hari + ':' + (n + 1));
  return true;
}

function catatLogAman_(aksi, hasil) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    catatLog_(aksi, 'sistem', hasil);
  } finally {
    lock.releaseLock();
  }
}

function kirimEmail_(ke, subjek, teks, html, namaUsaha) {
  if (tahanEmailUji_(ke, subjek, teks)) return; // Sheet uji: email ditahan, tidak dikirim
  MailApp.sendEmail({ to: ke, subject: subjek, body: teks, htmlBody: html, name: namaUsaha });
}

function cadanganSudahWaktunya_(terakhir, hari) {
  var t = String(terakhir || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return true;
  var selisihHari = Math.floor((Date.parse(hari + 'T00:00:00Z') - Date.parse(t + 'T00:00:00Z')) / 86400000);
  return selisihHari >= HARI_ANTAR_CADANGAN;
}

/**
 * Pintu masuk pemicu waktu. Langkah pertama hanya membaca tab Pengaturan (satu rentang kecil) dan satu properti.
 * Tab Barang, Transaksi, dan ItemTransaksi baru dibaca bila memang ada yang jatuh tempo.
 */
function pemicuBerkala() {
  var sekarang = sekarang_();
  var hari = Utilities.formatDate(sekarang, ZONA, 'yyyy-MM-dd');
  var menit = menitDariJam_(Utilities.formatDate(sekarang, ZONA, 'HH:mm'));

  var p = ambilPengaturan_();
  if (String(p.mode_demo).toLowerCase() === 'true') {
    // Demo tidak mengirim email. Sekali sehari, setelah jam reset, data dikembalikan ke keadaan awal (jenis toko).
    if (menit >= jamResetDemo_() * 60 && String(p.terakhir_reset_demo || '').slice(0, 10) !== hari) resetDemo_('toko');
    return;
  }

  var email = emailSah_(p.email_pemilik);
  var jam = RE_JAM.test(p.jam_laporan || '') ? p.jam_laporan : JAM_LAPORAN_BAWAAN;
  var lewatJam = menit >= menitDariJam_(jam);
  var stokJatuhTempo = !!email && PropertiesService.getScriptProperties().getProperty(KUNCI_CEK_STOK) === '1';
  var laporanJatuhTempo = !!email && lewatJam && String(p.terakhir_laporan || '').slice(0, 10) !== hari;
  var cadanganJatuhTempo = lewatJam && cadanganSudahWaktunya_(p.terakhir_cadangan, hari);

  if (!stokJatuhTempo && !laporanJatuhTempo && !cadanganJatuhTempo) return;

  if (stokJatuhTempo) peringatanStok_(p, email, hari);
  if (laporanJatuhTempo) laporanHarian_(email, hari);
  if (cadanganJatuhTempo) cadanganOtomatis_(hari);
}

/** Satu email ringkasan untuk barang menipis yang belum diperingatkan hari ini. */
function peringatanStok_(p, email, hari) {
  var props = PropertiesService.getScriptProperties();
  // Hapus penanda sebelum membaca: perubahan stok yang terjadi selama pemeriksaan memasangnya lagi.
  props.deleteProperty(KUNCI_CEK_STOK);

  var kunciHari = 'peringatan_' + hari.replace(/-/g, '');
  props.getKeys().forEach(function (k) {
    if (k.indexOf('peringatan_') === 0 && k !== kunciHari) props.deleteProperty(k);
  });
  var sudah = [];
  try { sudah = JSON.parse(props.getProperty(kunciHari) || '[]'); } catch (e) { sudah = []; }

  var baru = daftarMenipis_().filter(function (b) { return sudah.indexOf(b.id) === -1; });
  if (!baru.length) return;
  if (!bolehCoba_('stok', hari)) return;

  var nama = p.nama_usaha || 'Itungin';
  try {
    var isi = susunPeringatan_(nama, baru);
    kirimEmail_(email, isi.subjek, isi.teks, isi.html, nama);
    sudah = sudah.concat(baru.map(function (b) { return b.id; })).slice(-MAKS_DIPERINGATKAN);
    props.setProperty(kunciHari, JSON.stringify(sudah));
    catatLogAman_('peringatanStok', 'terkirim ' + baru.length + ' barang');
  } catch (err) {
    props.setProperty(KUNCI_CEK_STOK, '1'); // coba lagi di siklus berikutnya
    catatLogAman_('peringatanStok', 'gagal kirim');
  }
}

/** Laporan harian sekali per hari. Penanda diisi sebelum kirim (cegah dobel) dan dikembalikan bila gagal. */
function laporanHarian_(email, hari) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return; // sibuk: dicoba lagi 15 menit kemudian
  var lama;
  var nama;
  try {
    var p = ambilPengaturan_();
    if (String(p.terakhir_laporan || '').slice(0, 10) === hari) return; // sudah dikirim oleh proses lain
    if (!bolehCoba_('laporan', hari)) return;
    lama = p.terakhir_laporan || '';
    nama = p.nama_usaha || 'Itungin';
    setPengaturan_('terakhir_laporan', waktuIso_());
  } finally {
    lock.releaseLock();
  }

  try {
    var isi = susunLaporan_(nama, ringkasHari_(hari), daftarMenipis_());
    kirimEmail_(email, isi.subjek, isi.teks, isi.html, nama);
    catatLogAman_('laporanHarian', 'terkirim');
  } catch (err) {
    var l2 = LockService.getScriptLock();
    if (l2.tryLock(10000)) {
      try {
        setPengaturan_('terakhir_laporan', lama);
        catatLog_('laporanHarian', 'sistem', 'gagal kirim');
      } finally {
        l2.releaseLock();
      }
    }
  }
}

function cadanganOtomatis_(hari) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    if (!cadanganSudahWaktunya_(ambilPengaturan_().terakhir_cadangan, hari)) return;
    if (!bolehCoba_('cadangan', hari)) return;
    var h = buatCadangan_();
    catatLog_('cadangan', 'sistem', 'dibuat' + (h.dibuang ? ', ' + h.dibuang + ' salinan lama dibuang ke sampah' : ''));
  } catch (err) {
    catatLog_('cadangan', 'sistem', 'gagal');
  } finally {
    lock.releaseLock();
  }
}

/** Folder cadangan di Drive pemilik. Pemanggil memegang LockService. */
function folderCadangan_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('folder_cadangan');
  if (id) {
    try {
      var f = DriveApp.getFolderById(id);
      if (!f.isTrashed()) return f;
    } catch (e) { /* folder hilang: cari atau buat lagi */ }
  }
  var cari = DriveApp.getFoldersByName(NAMA_FOLDER_CADANGAN);
  var folder = null;
  while (cari.hasNext()) {
    var c = cari.next();
    if (!c.isTrashed()) { folder = c; break; }
  }
  if (!folder) folder = DriveApp.createFolder(NAMA_FOLDER_CADANGAN);
  props.setProperty('folder_cadangan', folder.getId());
  return folder;
}

/**
 * Salin Sheet ke folder cadangan, lalu buang (ke sampah Drive, bukan permanen) salinan di luar 8 terbaru.
 * Hanya menyentuh berkas berawalan "Cadangan - " di folder itu. Pemanggil memegang LockService.
 * Mengembalikan {nama, waktu, dibuang}.
 */
function buatCadangan_() {
  var p = ambilPengaturan_();
  var folder = folderCadangan_();
  var waktu = waktuIso_();
  var nama = AWALAN_CADANGAN + String(p.nama_usaha || 'Itungin').slice(0, 60) + ' - ' +
    waktu.slice(0, 10) + ' ' + waktu.slice(11, 16).replace(':', '.');
  DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId()).makeCopy(nama, folder);

  var salinan = [];
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (f.getName().indexOf(AWALAN_CADANGAN) === 0) salinan.push({ f: f, t: f.getDateCreated().getTime() });
  }
  salinan.sort(function (a, b) { return b.t - a.t; });
  var dibuang = 0;
  for (var i = SALINAN_DIPERTAHANKAN; i < salinan.length; i++) {
    salinan[i].f.setTrashed(true);
    dibuang++;
  }
  setPengaturan_('terakhir_cadangan', waktu);
  return { nama: nama, waktu: waktu, dibuang: dibuang };
}

/** Aksi `cadangkan` (pemilik): cadangan sekarang. */
function cadangkan_(data, peran) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var h = buatCadangan_();
    catatLog_('cadangkan', peran, 'dibuat' + (h.dibuang ? ', ' + h.dibuang + ' salinan lama dibuang ke sampah' : ''));
    SpreadsheetApp.flush();
    return sukses_({ waktu: h.waktu, dibuang: h.dibuang });
  } catch (err) {
    catatLog_('cadangkan', peran, 'gagal');
    return galat_('Cadangan gagal. Coba lagi.');
  } finally {
    lock.releaseLock();
  }
}

// ---- Pemicu (dipanggil dari setup) ----

/** Pasang pemicu 15 menit bila belum ada. Aman dijalankan ulang; duplikat dibuang. */
function pasangPemicu_() {
  var ada = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === NAMA_PEMICU; });
  if (!ada.length) {
    ScriptApp.newTrigger(NAMA_PEMICU).timeBased().everyMinutes(MENIT_PEMICU).create();
    return 'dipasang';
  }
  for (var i = 1; i < ada.length; i++) ScriptApp.deleteTrigger(ada[i]);
  return 'sudah ada';
}

/** Dari editor: lepas pemicu otomasi (misalnya sebelum memindahkan Sheet). */
function hapusPemicu() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === NAMA_PEMICU) ScriptApp.deleteTrigger(t);
  });
}

// ---- Alat uji dari editor (bukan aksi web) ----

/** Paksa satu pemeriksaan stok sekarang. Barang yang sudah diperingatkan hari ini tidak dikirim lagi. */
function ujiPeringatanStok() {
  tandaiCekStok_();
  pemicuBerkala();
}

/** Kirim laporan hari ini ke email pemilik sekarang, tanpa mengubah penanda "sudah dikirim". */
function ujiLaporanHarian() {
  var p = ambilPengaturan_();
  var email = emailSah_(p.email_pemilik);
  if (!email) throw new Error('email_pemilik di tab Pengaturan kosong atau tidak valid.');
  var nama = p.nama_usaha || 'Itungin';
  var isi = susunLaporan_(nama, ringkasHari_(hariIni_()), daftarMenipis_());
  kirimEmail_(email, '[UJI] ' + isi.subjek, isi.teks, isi.html, nama);
}

/** Buat satu cadangan sekarang. */
function ujiCadangan() {
  var h = cadangkan_({}, 'editor');
  if (!h.ok) throw new Error(h.galat);
}

// ===== Pasang.gs =====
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

// ===== Pengaturan.gs =====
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

// ===== Qris.gs =====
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

// ===== Setup.gs =====
/**
 * Setup. Jalankan `setup` dari editor Apps Script. AMAN dijalankan ulang:
 * - tab yang sudah ada tidak dikosongkan dan datanya tidak diubah;
 * - kunci Pengaturan yang sudah ada (termasuk garam_pin dan kedua hash PIN) tidak ditimpa;
 * - PIN_AWAL_* tidak wajib ada bila kedua hash sudah ada;
 * - format teks diterapkan juga ke tab yang sudah ada.
 *
 * PIN awal dibaca dari Script Properties PIN_AWAL_KASIR dan PIN_AWAL_PEMILIK (6 angka, beda satu sama lain),
 * diubah jadi hash, lalu kedua properti itu dihapus. PIN tidak pernah ditulis di kode atau log.
 */

var SKEMA = {
  Barang: ['id', 'nama', 'kategori', 'satuan', 'harga_jual', 'harga_modal', 'stok', 'batas_minimum', 'aktif', 'dibuat', 'diubah', 'kode'],
  Transaksi: ['id', 'nomor', 'waktu', 'kasir', 'total', 'diterima', 'kembalian', 'status', 'catatan_batal', 'metode', 'id_kasir', 'id_shift', 'sumber'],
  ItemTransaksi: ['id_transaksi', 'id_barang', 'nama_barang', 'jumlah', 'harga_jual', 'harga_modal'],
  BarangMasuk: ['id', 'waktu', 'id_barang', 'nama_barang', 'jumlah', 'harga_modal', 'oleh', 'jenis', 'alasan', 'stok_sebelum', 'stok_sesudah'],
  Kasir: ['id', 'nama', 'hash_pin', 'garam', 'aktif', 'dibuat', 'diubah'],
  Shift: ['id', 'id_kasir', 'nama_kasir', 'buka', 'tutup', 'modal_awal', 'tunai_sistem', 'qris_sistem', 'tunai_hitung', 'selisih', 'catatan', 'status', 'ditutup_oleh'],
  Pengaturan: ['kunci', 'nilai'],
  Log: ['waktu', 'aksi', 'peran', 'hasil']
};

// Kolom yang dipaksa berformat teks supaya Sheets tidak mengubah waktu ISO atau id jadi tanggal/angka.
var KOLOM_TEKS = {
  Barang: ['id', 'nama', 'kategori', 'satuan', 'dibuat', 'diubah', 'kode'],
  Transaksi: ['id', 'nomor', 'waktu', 'kasir', 'status', 'catatan_batal', 'metode', 'id_kasir', 'id_shift', 'sumber'],
  Kasir: ['id', 'nama', 'hash_pin', 'garam', 'dibuat', 'diubah'],
  Shift: ['id', 'id_kasir', 'nama_kasir', 'buka', 'tutup', 'catatan', 'status', 'ditutup_oleh'],
  ItemTransaksi: ['id_transaksi', 'id_barang', 'nama_barang'],
  BarangMasuk: ['id', 'waktu', 'id_barang', 'nama_barang', 'oleh', 'jenis', 'alasan'],
  Log: ['waktu', 'aksi', 'peran', 'hasil']
};

// Naikkan bersama "version" di web/package.json pada setiap rilis (docs/04-teknis.md, "Versi dan pembaruan klien").
var VERSI_SKRIP = '0.10.0';

var PENGATURAN_AWAL = {
  nama_usaha: 'Itungin',
  logo_url: '',
  email_pemilik: '',
  jam_laporan: '21:00',
  nomor_wa: '',
  versi_skrip: VERSI_SKRIP,
  mode_demo: 'false',
  jenis_demo: '',
  terakhir_reset_demo: '',
  zona_waktu: 'Asia/Jakarta',
  terakhir_cadangan: '',
  terakhir_laporan: '',
  qris_diperbarui: ''
};

function setup() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ss.setSpreadsheetTimeZone(ZONA);

    Object.keys(SKEMA).forEach(function (nama) {
      var sh = ss.getSheetByName(nama);
      if (!sh) sh = ss.insertSheet(nama);
      var kolom = SKEMA[nama];
      if (sh.getLastRow() === 0) {
        sh.getRange(1, 1, 1, kolom.length).setValues([kolom]).setFontWeight('bold');
        sh.setFrozenRows(1);
      } else {
        lengkapiHeader_(sh, kolom); // tab lama: hanya mengisi sel header yang masih kosong (kolom baru di ujung)
      }
    });

    // Format teks untuk kolom id/nomor/waktu. Hanya mengubah format sel, bukan isinya.
    Object.keys(KOLOM_TEKS).forEach(function (nama) {
      var sh = ss.getSheetByName(nama);
      KOLOM_TEKS[nama].forEach(function (k) {
        var c = SKEMA[nama].indexOf(k) + 1;
        sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@');
      });
    });

    // Pengaturan berisi hash dan jam: paksa teks supaya Sheets tidak mengubahnya jadi angka atau waktu.
    tab_('Pengaturan').getRange('A:B').setNumberFormat('@');

    var ada = ambilPengaturan_();
    Object.keys(PENGATURAN_AWAL).forEach(function (k) {
      if (!ada.hasOwnProperty(k)) setPengaturan_(k, PENGATURAN_AWAL[k]);
    });
    if (!ada.garam_pin) {
      // Garam baru akan membuat hash PIN yang ada tidak pernah cocok. Jangan diam-diam membuatnya.
      if (ada.hash_pin_kasir || ada.hash_pin_pemilik) {
        throw new Error('garam_pin hilang padahal hash PIN ada. Pulihkan garam_pin dari cadangan sebelum setup.');
      }
      setPengaturan_('garam_pin', Utilities.getUuid() + Utilities.getUuid());
    }

    setPengaturan_('versi_skrip', VERSI_SKRIP); // selalu mengikuti kode yang dijalankan
    aturPinAwal_();
    var kasir1 = migrasiKasir_();
    bersihkanPengguna_();

    // Hapus tab bawaan kosong ("Sheet1"/"Lembar1") bila ada, sisanya jangan disentuh.
    ss.getSheets().forEach(function (sh) {
      if (/^(Sheet1|Lembar1|Sheet 1)$/.test(sh.getName()) && sh.getLastRow() === 0 && ss.getSheets().length > 1) {
        ss.deleteSheet(sh);
      }
    });
    var pemicu = pasangPemicu_();
    catatLog_('setup', '', 'selesai, pemicu ' + pemicu + ', kasir ' + kasir1);
  } finally {
    lock.releaseLock();
  }
}

/** Isi sel header yang kosong. Header yang sudah terisi tidak pernah diubah. */
function lengkapiHeader_(sh, kolom) {
  var r = sh.getRange(1, 1, 1, kolom.length);
  var v = r.getValues()[0];
  var ubah = false;
  for (var i = 0; i < kolom.length; i++) {
    if (String(v[i]) === '') {
      v[i] = kolom[i];
      ubah = true;
    }
  }
  if (ubah) r.setValues([v]).setFontWeight('bold');
}

/**
 * Migrasi M6: PIN kasir bersama yang lama menjadi akun "Kasir 1" (hash dan garam yang sama, jadi PIN lama tetap
 * berlaku). Hanya berjalan bila tab Kasir masih kosong, jadi aman dijalankan ulang.
 */
function migrasiKasir_() {
  if (bacaTabel_('Kasir').baris.length) return 'sudah ada';
  var p = ambilPengaturan_();
  if (!p.hash_pin_kasir || !p.garam_pin) return 'tanpa PIN lama';
  var sh = tab_('Kasir');
  var waktu = waktuIso_();
  var baris = [Utilities.getUuid(), 'Kasir 1', p.hash_pin_kasir, p.garam_pin, true, waktu, waktu];
  sh.getRange(sh.getLastRow() + 1, 1, 1, baris.length).setValues([baris]);
  return 'Kasir 1 dibuat';
}

function aturPinAwal_() {
  var props = PropertiesService.getScriptProperties();
  var kasir = props.getProperty('PIN_AWAL_KASIR');
  var pemilik = props.getProperty('PIN_AWAL_PEMILIK');
  var p = ambilPengaturan_();
  var sudahAda = !!(p.hash_pin_kasir && p.hash_pin_pemilik);

  if (sudahAda) {
    // Hash yang ada tidak pernah ditimpa. Properti PIN yang tersisa (bila ada) dihapus saja.
    if (kasir !== null) props.deleteProperty('PIN_AWAL_KASIR');
    if (pemilik !== null) props.deleteProperty('PIN_AWAL_PEMILIK');
    return;
  }

  if (!kasir && !pemilik) {
    // Pemasangan lewat layar /setup: tidak perlu PIN awal. Kode sekali pakai dibuat (bila belum ada) dan ditampilkan di Log.
    buatKodeSetup_(false);
    return;
  }
  if (!kasir || !pemilik) {
    throw new Error('PIN awal belum lengkap. Isi KEDUA PIN_AWAL_KASIR dan PIN_AWAL_PEMILIK di Properti Skrip, atau kosongkan keduanya dan pakai kode setup.');
  }
  var ok = /^\d{6}$/;
  if (!ok.test(kasir) || !ok.test(pemilik)) {
    throw new Error('PIN awal harus 6 angka (kedua properti).');
  }
  if (kasir === pemilik) {
    throw new Error('PIN kasir dan PIN pemilik tidak boleh sama.');
  }
  setPengaturan_('hash_pin_kasir', hashPin_(kasir, p.garam_pin));
  setPengaturan_('hash_pin_pemilik', hashPin_(pemilik, p.garam_pin));
  props.deleteProperty('PIN_AWAL_KASIR');
  props.deleteProperty('PIN_AWAL_PEMILIK');
}

/**
 * Isi barang contoh toko untuk uji dari editor. Hanya berjalan bila tab Barang masih kosong,
 * jadi tidak pernah menimpa data. Data contoh lain (warkop) lewat layar /setup (lihat Contoh.gs).
 */
function isiContohBarang() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (tab_('Barang').getLastRow() > 1) {
      throw new Error('Tab Barang sudah berisi data. Tidak ada yang diubah.');
    }
    var n = isiContoh_('toko');
    catatLog_('isiContohBarang', '', n + ' barang');
  } finally {
    lock.releaseLock();
  }
}

// ===== Shift.gs =====
/**
 * Buka dan tutup shift. Satu akun hanya punya satu shift terbuka, dan shift TIDAK tertutup sendiri saat keluar
 * atau masuk lagi. Setiap yang menjual (kasir dan pemilik) wajib punya shift terbuka. Angka penutupan dihitung ulang
 * di server dari transaksi shift itu lalu dibekukan; hitungan laci datang dari orang yang menghitungnya.
 */

var MAKS_CATATAN_SHIFT = 200;
var PENANDA_KOREKSI = '[koreksi setelah tutup shift]';

function angkaAtauNull_(v) {
  return v === '' || v === null || v === undefined ? null : Number(v);
}

function bentukShift_(s) {
  var tutupNama = String(s.ditutup_oleh || '');
  return {
    id: String(s.id),
    id_kasir: String(s.id_kasir),
    nama_kasir: String(s.nama_kasir),
    buka: teksWaktu_(s.buka),
    tutup: s.tutup === '' ? '' : teksWaktu_(s.tutup),
    modal_awal: Number(s.modal_awal),
    tunai_sistem: angkaAtauNull_(s.tunai_sistem),
    qris_sistem: angkaAtauNull_(s.qris_sistem),
    tunai_hitung: angkaAtauNull_(s.tunai_hitung),
    selisih: angkaAtauNull_(s.selisih),
    catatan: String(s.catatan || ''),
    status: String(s.status),
    ditutup_oleh: tutupNama,
    paksa: String(s.status) === 'tutup' && tutupNama !== '' && tutupNama !== String(s.nama_kasir),
    kemarin: String(s.status) === 'buka' && teksWaktu_(s.buka).slice(0, 10) < hariIni_()
  };
}

/** Baris Shift terbuka milik akun, atau null. Aman bila tab Shift belum ada (sebelum setup). */
function shiftTerbukaUntuk_(idKasir) {
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Shift')) return null;
  var hasil = null;
  bacaTabel_('Shift').baris.forEach(function (s) {
    if (s.id && String(s.id_kasir) === idKasir && String(s.status) === 'buka') hasil = s;
  });
  return hasil;
}

/**
 * Jumlah dan total (tunai, QRIS) per id_shift untuk shift pada `daftarShift` (baris tab Shift). Transaksi batal tidak
 * dihitung ke total. Hanya transaksi pada rentang tanggal shift-shift itu (dengan margin sehari) yang dibaca: transaksi
 * sebuah shift selalu bertanggal di antara buka dan tutupnya (penjualan antrean digeser ke dalam shift), jadi hasilnya sama
 * dengan membaca seluruh tab. Mengembalikan {id_shift: {jumlah, batal, tunai, qris}}.
 */
function totalPerShift_(daftarShift) {
  var peta = {};
  if (!daftarShift || !daftarShift.length) return peta;
  var hari = hariIni_();
  var dari = '9999-99-99', sampai = '0000-00-00';
  var diminta = {};
  daftarShift.forEach(function (s) {
    diminta[String(s.id)] = true;
    var buka = teksWaktu_(s.buka).slice(0, 10);
    var tutup = s.tutup === '' || s.tutup === undefined ? hari : teksWaktu_(s.tutup).slice(0, 10);
    if (buka < dari) dari = buka;
    if (tutup > sampai) sampai = tutup;
  });
  dari = geserTanggal_(dari, -1);
  sampai = geserTanggal_(sampai, 1);
  bacaTransaksiRentang_(dari, sampai).baris.forEach(function (t) {
    var k = String(t.id_shift || '');
    if (!k || !t.id || !diminta[k]) return;
    var o = peta[k] || (peta[k] = { jumlah: 0, batal: 0, tunai: 0, qris: 0 });
    if (String(t.status) === 'batal') { o.batal++; return; }
    o.jumlah++;
    if (metodeTransaksi_(t) === 'qris') o.qris += Number(t.total);
    else o.tunai += Number(t.total);
  });
  return peta;
}

function nolTotal_() {
  return { jumlah: 0, batal: 0, tunai: 0, qris: 0 };
}

/** Aksi `bukaShift`: data = {id, modal_awal}. Id dari HP, jadi kirim ganda tidak membuka dua shift. */
function bukaShift_(data, peran, sesi) {
  var id = data.id;
  if (typeof id !== 'string' || !RE_UUID.test(id)) return galat_('Id shift tidak valid');
  if (!bulat_(data.modal_awal, 0, MAKS_UANG)) return galat_('Modal awal tidak valid');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var terbuka = shiftTerbukaUntuk_(sesi.id);
    if (terbuka) {
      if (String(terbuka.id) === id) return sukses_({ shift: bentukShift_(terbuka), ulang: true });
      return galat_('Shift sudah terbuka', { shift: bentukShift_(terbuka) });
    }
    var sudahAda = false;
    bacaTabel_('Shift').baris.forEach(function (s) { if (String(s.id) === id) sudahAda = true; });
    if (sudahAda) return galat_('Shift ini sudah ditutup. Buka shift baru.');

    var sh = tab_('Shift');
    var waktu = waktuIso_();
    var baris = [id, sesi.id, sesi.nama, waktu, '', data.modal_awal, '', '', '', '', '', 'buka', ''];
    sh.getRange(sh.getLastRow() + 1, 1, 1, baris.length).setValues([baris]);
    bersihkanDashboard_();
    catatLog_('bukaShift', peran, sesi.nama + ', modal ' + data.modal_awal);
    SpreadsheetApp.flush();
    return sukses_({ shift: bentukShift_({ id: id, id_kasir: sesi.id, nama_kasir: sesi.nama, buka: waktu, tutup: '', modal_awal: data.modal_awal, tunai_sistem: '', qris_sistem: '', tunai_hitung: '', selisih: '', catatan: '', status: 'buka', ditutup_oleh: '' }), ulang: false });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Aksi `shiftSaya`: shift terbuka milik akun yang masuk, atau null. Dengan data.rinci = true ikut membawa angka
 * berjalan (jumlah transaksi, tunai, QRIS, "seharusnya ada"); itu membaca transaksi pada rentang tanggal shift itu (bukan seluruh tab), dan hanya
 * diminta halaman Shift.
 */
function shiftSaya_(data, peran, sesi) {
  var s = shiftTerbukaUntuk_(sesi.id);
  if (!s) return sukses_({ shift: null });
  var hasil = bentukShift_(s);
  if (data && data.rinci === true) {
    var t = totalPerShift_([s])[String(s.id)] || nolTotal_();
    hasil.berjalan = { jumlah: t.jumlah, batal: t.batal, tunai: t.tunai, qris: t.qris, seharusnya: Number(s.modal_awal) + t.tunai };
  }
  return sukses_({ shift: hasil });
}

/**
 * Aksi `tutupShift`: data = {id, tunai_hitung, catatan?}. Kasir menutup shiftnya sendiri; pemilik boleh menutup shift
 * siapa pun (tutup paksa, misalnya kasir lupa menutup). Selisih = tunai_hitung - (modal_awal + total tunai selesai di
 * shift itu), dan catatan wajib bila selisih tidak nol. Menutup shift yang sudah tutup mengembalikan hasil yang sama.
 */
function tutupShift_(data, peran, sesi) {
  var id = data.id;
  if (typeof id !== 'string' || !RE_UUID.test(id)) return galat_('Id shift tidak valid');
  if (!bulat_(data.tunai_hitung, 0, MAKS_UANG)) return galat_('Uang tunai di laci tidak valid');
  var catatan = '';
  if (data.catatan !== undefined && data.catatan !== '') {
    catatan = teks_(data.catatan, 1, MAKS_CATATAN_SHIFT);
    if (catatan === null) return galat_('Catatan terlalu panjang');
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var s = null;
    bacaTabel_('Shift').baris.forEach(function (x) { if (String(x.id) === id) s = x; });
    if (!s) return galat_('Shift tidak ditemukan');
    if (peran !== 'pemilik' && String(s.id_kasir) !== sesi.id) return galat_('Itu bukan shiftmu');
    if (String(s.status) === 'tutup') return sukses_({ shift: bentukShift_(s), ulang: true });

    var t = totalPerShift_([s])[id] || nolTotal_();
    var seharusnya = Number(s.modal_awal) + t.tunai;
    var selisih = data.tunai_hitung - seharusnya;
    if (selisih !== 0 && catatan === '') return galat_('Isi catatan karena uang laci tidak sama dengan hitungan sistem', { perluCatatan: true, seharusnya: seharusnya, selisih: selisih });

    var waktu = waktuIso_();
    var baris = [id, String(s.id_kasir), String(s.nama_kasir), teksWaktu_(s.buka), waktu, Number(s.modal_awal), t.tunai, t.qris, data.tunai_hitung, selisih, catatan, 'tutup', sesi.nama];
    tab_('Shift').getRange(s._baris, 1, 1, baris.length).setValues([baris]);
    bersihkanDashboard_();
    catatLog_('tutupShift', peran, String(s.nama_kasir) + ', selisih ' + selisih + (sesi.nama !== String(s.nama_kasir) ? ', ditutup paksa oleh ' + sesi.nama : ''));
    SpreadsheetApp.flush();
    var hasil = bentukShift_({ id: id, id_kasir: s.id_kasir, nama_kasir: s.nama_kasir, buka: teksWaktu_(s.buka), tutup: waktu, modal_awal: s.modal_awal, tunai_sistem: t.tunai, qris_sistem: t.qris, tunai_hitung: data.tunai_hitung, selisih: selisih, catatan: catatan, status: 'tutup', ditutup_oleh: sesi.nama });
    return sukses_({ shift: hasil, ringkas: { jumlah: t.jumlah, batal: t.batal, seharusnya: seharusnya }, ulang: false });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Aksi `daftarShift` (pemilik): data = {tanggal?}. Shift yang dibuka atau ditutup pada tanggal itu, ditambah (untuk hari ini)
 * semua shift yang masih terbuka. Shift yang sudah ditutup ditandai `koreksi` bila transaksinya berubah sesudah dibekukan
 * (pembatalan setelah tutup shift).
 */
function daftarShift_(data) {
  var tanggal = hariIni_();
  if (typeof data.tanggal === 'string' && RE_TANGGAL.test(data.tanggal)) tanggal = data.tanggal;
  var hariIniTanggal = tanggal === hariIni_();
  var dipilih = bacaTabel_('Shift').baris.filter(function (s) {
    if (!s.id) return false;
    var buka = teksWaktu_(s.buka).slice(0, 10);
    var tutup = s.tutup === '' ? '' : teksWaktu_(s.tutup).slice(0, 10);
    var terbuka = String(s.status) === 'buka';
    return buka === tanggal || tutup === tanggal || (terbuka && hariIniTanggal);
  });
  var peta = totalPerShift_(dipilih);
  var daftar = [];
  dipilih.forEach(function (s) {
    var terbuka = String(s.status) === 'buka';
    var h = bentukShift_(s);
    var t = peta[String(s.id)] || nolTotal_();
    if (terbuka) {
      h.berjalan = { jumlah: t.jumlah, batal: t.batal, tunai: t.tunai, qris: t.qris, seharusnya: Number(s.modal_awal) + t.tunai };
    } else if (t.tunai !== Number(s.tunai_sistem) || t.qris !== Number(s.qris_sistem)) {
      h.koreksi = { tunai: t.tunai - Number(s.tunai_sistem), qris: t.qris - Number(s.qris_sistem) };
    }
    daftar.push(h);
  });
  daftar.sort(function (a, b) { return a.buka < b.buka ? 1 : a.buka > b.buka ? -1 : 0; });
  return sukses_({ tanggal: tanggal, shift: daftar.slice(0, 100) });
}

/** Ringkasan shift untuk laporan dan dashboard: yang ditutup pada tanggal itu, dan semua yang masih terbuka. */
function ringkasShift_(tanggal) {
  var hasil = { ditutup: [], belumDitutup: [] };
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Shift')) return hasil;
  bacaTabel_('Shift').baris.forEach(function (s) {
    if (!s.id) return;
    if (String(s.status) === 'buka') {
      hasil.belumDitutup.push({ nama: String(s.nama_kasir), sejak: teksWaktu_(s.buka) });
    } else if (teksWaktu_(s.tutup).slice(0, 10) === tanggal) {
      hasil.ditutup.push({ nama: String(s.nama_kasir), selisih: Number(s.selisih), tunai: Number(s.tunai_sistem), qris: Number(s.qris_sistem), catatan: String(s.catatan || '') });
    }
  });
  return hasil;
}

// ===== Transaksi.gs =====
/** Simpan transaksi dan kurangi stok. Semua penulisan di bawah LockService. */

var MAKS_BARIS = 50;
var MAKS_JUMLAH = 999;
var MAKS_UANG = 1000000000;
var RE_UUID = /^[0-9a-fA-F-]{36}$/;

function bulat_(v, min, maks) {
  return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= min && v <= maks;
}

var RE_WAKTU_JAKARTA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/;
var BATAS_LAMPAU_MS = 72 * 3600 * 1000;
var BATAS_DEPAN_MS = 2 * 60 * 1000;
var TOLERANSI_SHIFT_MS = 5 * 60 * 1000;

/**
 * Aksi `buatTransaksi`: data = {id, item:[{id_barang, jumlah}], diterima, izinStokMinus?}.
 * Total dihitung di server dari harga di tab Barang. Harga dari HP tidak dipercaya.
 * `id` dibuat di HP: mengirim id yang sama lagi mengembalikan transaksi yang sudah ada.
 *
 * Dari antrean HP (M7), data juga memuat `antrean: true`, `waktu_klien` (waktu Jakarta saat dicatat), `id_shift_klien`,
 * `total_klien`, dan `luring` (dicatat saat HP benar-benar offline). Aturannya ada di docs/04-teknis.md §5. Penolakan
 * membawa `data.kode`: stok, harga, shift, waktu, qris, barang, atau format.
 */
function buatTransaksi_(data, peran, sesi) {
  var id = data.id;
  if (typeof id !== 'string' || !RE_UUID.test(id)) return galat_('Id transaksi tidak valid');
  if (!Array.isArray(data.item) || data.item.length < 1 || data.item.length > MAKS_BARIS) {
    return galat_('Isi keranjang tidak valid');
  }
  var antrean = data.antrean === true;
  var luring = antrean && data.luring === true;
  if (antrean) {
    if (typeof data.waktu_klien !== 'string' || !RE_WAKTU_JAKARTA.test(data.waktu_klien) || isNaN(Date.parse(data.waktu_klien))) {
      return galat_('Waktu transaksi tidak valid', { kode: 'format' });
    }
    if (typeof data.id_shift_klien !== 'string' || !RE_UUID.test(data.id_shift_klien)) return galat_('Shift transaksi tidak valid', { kode: 'format' });
    if (!bulat_(data.total_klien, 0, MAKS_UANG)) return galat_('Total transaksi tidak valid', { kode: 'format' });
  }
  var metode = data.metode === undefined ? 'tunai' : data.metode;
  if (metode !== 'tunai' && metode !== 'qris') return galat_('Metode bayar tidak valid');
  if (luring && metode === 'qris') return galat_('QRIS tidak bisa dicatat saat offline', { kode: 'qris' });
  if (metode === 'tunai' && !bulat_(data.diterima, 0, MAKS_UANG)) return galat_('Uang diterima tidak valid');
  if (metode === 'qris' && !qrisAda_()) return galat_('QRIS belum diatur oleh pemilik');

  // Gabungkan baris dengan barang yang sama.
  var diminta = {};
  var urutan = [];
  for (var i = 0; i < data.item.length; i++) {
    var it = data.item[i];
    if (!it || typeof it.id_barang !== 'string' || !bulat_(it.jumlah, 1, MAKS_JUMLAH)) {
      return galat_('Isi keranjang tidak valid');
    }
    if (!diminta.hasOwnProperty(it.id_barang)) {
      diminta[it.id_barang] = 0;
      urutan.push(it.id_barang);
    }
    diminta[it.id_barang] += it.jumlah;
    if (diminta[it.id_barang] > MAKS_JUMLAH) return galat_('Jumlah terlalu besar');
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    // 1. Sudah pernah disimpan dengan id ini?
    var shT = tab_('Transaksi');
    var nT = shT.getLastRow() - 1;
    var kolomIdNomor = nT >= 1 ? shT.getRange(2, 1, nT, 2).getValues() : [];
    for (var r = 0; r < kolomIdNomor.length; r++) {
      if (String(kolomIdNomor[r][0]) === id) {
        return sukses_(ulangTransaksi_(r + 2, id));
      }
    }

    // Setiap yang menjual wajib punya shift. Dicek setelah pemeriksaan id ganda: kirim ulang tetap dijawab.
    var shiftAktif;
    var waktu = waktuIso_();
    if (antrean) {
      // Dari antrean: shift yang ditunjuk HP (milik akun yang sama), dan waktu penjualan di dalam rentang shift itu.
      shiftAktif = null;
      bacaTabel_('Shift').baris.forEach(function (sf) { if (String(sf.id) === data.id_shift_klien) shiftAktif = sf; });
      if (!shiftAktif || String(shiftAktif.id_kasir) !== sesi.id) return galat_('Shift transaksi tidak cocok', { kode: 'shift' });
      var sekarangMs = sekarang_().getTime();
      var jualMs = Date.parse(data.waktu_klien);
      if (jualMs > sekarangMs + BATAS_DEPAN_MS || jualMs < sekarangMs - BATAS_LAMPAU_MS) return galat_('Waktu transaksi di luar batas', { kode: 'waktu' });
      var bukaMs = Date.parse(teksWaktu_(shiftAktif.buka));
      var tutupMs = String(shiftAktif.status) === 'tutup' ? Date.parse(teksWaktu_(shiftAktif.tutup)) : null;
      if (jualMs < bukaMs) {
        if (bukaMs - jualMs > TOLERANSI_SHIFT_MS) return galat_('Waktu transaksi sebelum shift dibuka', { kode: 'waktu' });
        jualMs = bukaMs;
      }
      if (tutupMs !== null && jualMs > tutupMs) {
        if (jualMs - tutupMs > TOLERANSI_SHIFT_MS) return galat_('Waktu transaksi sesudah shift ditutup', { kode: 'waktu' });
        jualMs = tutupMs;
      }
      waktu = Utilities.formatDate(new Date(jualMs), ZONA, "yyyy-MM-dd'T'HH:mm:ssXXX");
    } else {
      shiftAktif = shiftTerbukaUntuk_(sesi.id);
      if (!shiftAktif) return galat_('Buka shift dulu sebelum menjual', { perluShift: true });
    }

    // 2. Harga dan stok dari Sheet.
    var barang = bacaTabel_('Barang');
    var peta = {};
    barang.baris.forEach(function (b) { if (b.id) peta[String(b.id)] = b; });

    var rincian = [];
    var total = 0;
    var kurang = [];
    for (var k = 0; k < urutan.length; k++) {
      var b = peta[urutan[k]];
      if (!b || !benar_(b.aktif)) return galat_('Ada barang yang tidak tersedia', { kode: 'barang' });
      var jumlah = diminta[urutan[k]];
      var jual = Number(b.harga_jual);
      var modal = Number(b.harga_modal);
      var stok = Number(b.stok);
      if (!bulat_(jual, 0, MAKS_UANG) || !bulat_(modal, 0, MAKS_UANG) || !isFinite(stok)) {
        return galat_('Data barang tidak valid. Hubungi pemilik.');
      }
      if (jumlah > stok) {
        kurang.push({ id_barang: String(b.id), nama: String(b.nama), stok: stok, jumlah: jumlah });
      }
      total += jual * jumlah;
      rincian.push({
        _baris: b._baris,
        id_barang: String(b.id),
        nama_barang: String(b.nama),
        jumlah: jumlah,
        harga_jual: jual,
        harga_modal: modal,
        stokLama: stok,
        batas: Number(b.batas_minimum)
      });
    }
    if (total > MAKS_UANG) return galat_('Total terlalu besar');
    // Total di layar (yang dibayar pelanggan) harus sama dengan total server; selisih tidak diam-diam dibetulkan.
    if (antrean && data.total_klien !== total) return galat_('Harga berubah', { kode: 'harga', totalServer: total, totalKlien: data.total_klien });
    // QRIS: yang diterima persis total, tanpa kembalian. Tunai: uang yang dihitung kasir.
    var diterima = metode === 'qris' ? total : data.diterima;
    if (diterima < total) return galat_('Uang diterima kurang dari total');

    // Aturan stok (PRD §6): kasir ditolak; pemilik boleh lanjut hanya bila sudah mengizinkan.
    // Entri yang dicatat saat HP benar-benar offline (`luring`) boleh membuat stok minus: barangnya sudah diserahkan.
    var stokMinusLuring = false;
    if (kurang.length) {
      var boleh = (peran === 'pemilik' && data.izinStokMinus === true) || luring;
      if (!boleh) {
        return galat_('Stok tidak cukup', { kode: 'stok', kurang: kurang, bisaLanjut: peran === 'pemilik' });
      }
      stokMinusLuring = luring && !(peran === 'pemilik' && data.izinStokMinus === true);
    }

    // 3. Nomor transaksi: urutan per hari, dihitung dari tab (tetap benar bila Sheet diurutkan ulang).
    var tanggal = waktu.slice(0, 10).replace(/-/g, ''); // tanggal penjualan (sama dengan hari ini kecuali dari antrean)
    var awalan = 'TRX-' + tanggal + '-';
    var urutMaks = 0;
    for (var m = 0; m < kolomIdNomor.length; m++) {
      var no = String(kolomIdNomor[m][1]);
      if (no.indexOf(awalan) === 0) {
        var u = parseInt(no.slice(awalan.length), 10);
        if (u > urutMaks) urutMaks = u;
      }
    }
    var nomor = awalan + ('0000' + (urutMaks + 1)).slice(-4);
    var kembalian = diterima - total;
    var sumber = antrean ? (luring ? 'luring' : 'antrean') : 'langsung';

    // 4. Tulis: transaksi, item, lalu stok.
    shT.appendRow([id, nomor, waktu, sesi.nama, total, diterima, kembalian, 'selesai', '', metode, sesi.id, String(shiftAktif.id), sumber]);

    var shI = tab_('ItemTransaksi');
    var barisItem = rincian.map(function (x) {
      return [id, x.id_barang, x.nama_barang, x.jumlah, x.harga_jual, x.harga_modal];
    });
    shI.getRange(shI.getLastRow() + 1, 1, barisItem.length, 6).setValues(barisItem);

    var shB = tab_('Barang');
    var kolomStok = SKEMA.Barang.indexOf('stok') + 1;
    var nB = shB.getLastRow() - 1;
    var rangeStok = shB.getRange(2, kolomStok, nB, 1);
    var stokSemua = rangeStok.getValues();
    var stokBaru = {};
    rincian.forEach(function (x) {
      var baru = x.stokLama - x.jumlah;
      stokSemua[x._baris - 2][0] = baru;
      stokBaru[x.id_barang] = baru;
    });
    rangeStok.setValues(stokSemua);

    // Stok berubah karena transaksi: `diubah` ikut diperbarui untuk barang yang terlibat saja.
    var kolomDiubah = SKEMA.Barang.indexOf('diubah') + 1;
    var rangeDiubah = shB.getRange(2, kolomDiubah, nB, 1);
    var diubahSemua = rangeDiubah.getValues();
    rincian.forEach(function (x) {
      diubahSemua[x._baris - 2][0] = waktu;
    });
    rangeDiubah.setValues(diubahSemua);

    // Alur 2 PRD: bila ada barang terjual yang kini menipis, minta pemicu waktu memeriksanya.
    if (rincian.some(function (x) { return menipis_(x.stokLama - x.jumlah, x.batas); })) tandaiCekStok_();

    bersihkanDashboard_();
    catatLog_('buatTransaksi', peran, nomor + ' selesai (' + metode + ', ' + sumber + ')' + (stokMinusLuring ? ', stok minus karena dicatat saat offline' : ''));
    SpreadsheetApp.flush();

    return sukses_({
      transaksi: { id: id, nomor: nomor, waktu: waktu, kasir: sesi.nama, id_kasir: sesi.id, metode: metode, sumber: sumber, total: total, diterima: diterima, kembalian: kembalian, status: 'selesai' },
      item: rincian.map(function (x) {
        return { id_barang: x.id_barang, nama_barang: x.nama_barang, jumlah: x.jumlah, harga_jual: x.harga_jual, subtotal: x.harga_jual * x.jumlah };
      }),
      stok: stokBaru,
      ulang: false
    });
  } finally {
    lock.releaseLock();
  }
}

/** Susun ulang jawaban untuk id yang sudah tersimpan. Stok tidak diubah lagi. */
function ulangTransaksi_(barisSheet, id) {
  var kT = SKEMA.Transaksi;
  var v = tab_('Transaksi').getRange(barisSheet, 1, 1, kT.length).getValues()[0];
  var t = {};
  kT.forEach(function (nama, i) { t[nama] = v[i]; });
  var items = bacaTabel_('ItemTransaksi').baris
    .filter(function (x) { return String(x.id_transaksi) === id; })
    .map(function (x) {
      return { id_barang: String(x.id_barang), nama_barang: String(x.nama_barang), jumlah: Number(x.jumlah), harga_jual: Number(x.harga_jual), subtotal: Number(x.harga_jual) * Number(x.jumlah) };
    });
  return {
    transaksi: { id: id, nomor: String(t.nomor), waktu: String(t.waktu), kasir: labelKasir_(t), id_kasir: String(t.id_kasir || ''), metode: metodeTransaksi_(t), sumber: sumberTransaksi_(t), total: Number(t.total), diterima: Number(t.diterima), kembalian: Number(t.kembalian), status: String(t.status) },
    item: items,
    stok: {},
    ulang: true
  };
}

/** Metode data lama (kolom kosong) dibaca sebagai tunai. */
function metodeTransaksi_(t) {
  return String(t.metode) === 'qris' ? 'qris' : 'tunai';
}

/** Sumber data lama (kolom kosong) dibaca `langsung`. */
function sumberTransaksi_(t) {
  var v = String(t.sumber || '');
  return v === 'antrean' || v === 'luring' ? v : 'langsung';
}

/** Nama kasir untuk tampilan. Data lama hanya punya peran ("kasir" atau "pemilik") tanpa id akun. */
function labelKasir_(t) {
  if (t.id_kasir) return String(t.kasir);
  return String(t.kasir) === 'pemilik' ? 'Pemilik' : 'Kasir (lama)';
}

function bentukTransaksi_(t, item) {
  return {
    id: String(t.id),
    nomor: String(t.nomor),
    waktu: teksWaktu_(t.waktu),
    kasir: labelKasir_(t),
    id_kasir: String(t.id_kasir || ''),
    metode: metodeTransaksi_(t),
    sumber: sumberTransaksi_(t),
    total: Number(t.total),
    diterima: Number(t.diterima),
    kembalian: Number(t.kembalian),
    status: String(t.status),
    catatan_batal: String(t.catatan_batal || ''),
    item: item || []
  };
}

function bentukItem_(x) {
  return {
    id_barang: String(x.id_barang),
    nama_barang: String(x.nama_barang),
    jumlah: Number(x.jumlah),
    harga_jual: Number(x.harga_jual),
    subtotal: Number(x.harga_jual) * Number(x.jumlah)
  };
}

var RE_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
var MAKS_RIWAYAT = 500;

/**
 * Aksi `daftarTransaksi`: data = {tanggal?: 'YYYY-MM-DD'}.
 * Pemilik: semua transaksi pada tanggal itu. Kasir: SELALU hari ini dan hanya transaksi kasir,
 * apa pun yang dikirim. Harga modal tidak pernah ikut.
 */
function daftarTransaksi_(data, peran, sesi) {
  var tanggal = hariIni_();
  if (peran === 'pemilik' && typeof data.tanggal === 'string' && RE_TANGGAL.test(data.tanggal)) {
    tanggal = data.tanggal;
  }
  var rentang = bacaTransaksiRentang_(tanggal, tanggal);
  var terpilih = rentang.baris.filter(function (t) {
    if (!t.id || teksWaktu_(t.waktu).indexOf(tanggal) !== 0) return false;
    return peran === 'pemilik' || String(t.id_kasir) === sesi.id;
  });
  // Terbaru dulu. Waktu hanya sampai detik, jadi nomor (berurutan per hari) jadi pembeda.
  terpilih.sort(function (a, b) {
    var wa = teksWaktu_(a.waktu) + '|' + String(a.nomor);
    var wb = teksWaktu_(b.waktu) + '|' + String(b.nomor);
    return wa < wb ? 1 : wa > wb ? -1 : 0;
  });
  terpilih = terpilih.slice(0, MAKS_RIWAYAT);

  var perId = {};
  terpilih.forEach(function (t) { perId[String(t.id)] = []; });
  if (terpilih.length) {
    bacaItemUntuk_(perId, rentang.idEkor).baris.forEach(function (x) {
      var k = String(x.id_transaksi);
      if (perId.hasOwnProperty(k)) perId[k].push(bentukItem_(x));
    });
  }
  return sukses_({
    tanggal: tanggal,
    transaksi: terpilih.map(function (t) { return bentukTransaksi_(t, perId[String(t.id)]); })
  });
}

/**
 * Aksi `batalkanTransaksi` (pemilik): data = {id, catatan?}.
 * Transaksi ditandai `batal` (tidak dihapus) dan stok setiap item dikembalikan. Membatalkan yang sudah batal
 * tidak mengembalikan stok lagi. Waktu dan pelaku pembatalan tercatat di Log.
 */
function batalkanTransaksi_(data, peran) {
  var id = data.id;
  if (typeof id !== 'string' || !RE_UUID.test(id)) return galat_('Id transaksi tidak valid');
  var catatan = '';
  if (data.catatan !== undefined && data.catatan !== '') {
    catatan = teks_(data.catatan, 1, 200);
    if (catatan === null) return galat_('Catatan terlalu panjang');
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var t = null;
    bacaTabel_('Transaksi').baris.forEach(function (x) { if (String(x.id) === id) t = x; });
    if (!t) return galat_('Transaksi tidak ditemukan');
    if (String(t.status) === 'batal') {
      return sukses_({ transaksi: bentukTransaksi_(t, []), stok: {}, ulang: true });
    }

    var items = bacaTabel_('ItemTransaksi').baris.filter(function (x) { return String(x.id_transaksi) === id; });
    var peta = {};
    var barangPerId = {};
    bacaTabel_('Barang').baris.forEach(function (b) { barangPerId[String(b.id)] = b; });
    var stokBaru = {};
    var petaBaris = {};
    var hilang = 0;
    items.forEach(function (x) {
      var b = barangPerId[String(x.id_barang)];
      if (!b) { hilang++; return; }
      var dasar = peta.hasOwnProperty(b._baris) ? peta[b._baris] : Number(b.stok);
      peta[b._baris] = dasar + Number(x.jumlah);
      petaBaris[b._baris] = peta[b._baris];
      stokBaru[String(b.id)] = peta[b._baris];
    });

    var waktu = waktuIso_();
    // Pembatalan sesudah shift transaksi itu ditutup tidak mengubah angka shift yang sudah dibeku; ditandai di catatan.
    var idShiftTrx = String(t.id_shift || '');
    if (idShiftTrx) {
      bacaTabel_('Shift').baris.forEach(function (sf) {
        if (String(sf.id) === idShiftTrx && String(sf.status) === 'tutup') catatan = (catatan ? catatan + ' ' : '') + PENANDA_KOREKSI;
      });
    }
    tab_('Transaksi').getRange(t._baris, SKEMA.Transaksi.indexOf('status') + 1, 1, 2).setValues([['batal', catatan]]);
    if (Object.keys(petaBaris).length) perbaruiStokBaris_(petaBaris, waktu);
    bersihkanDashboard_();
    catatLog_('batalkanTransaksi', peran, String(t.nomor) + ' dibatalkan' + (hilang ? ', ' + hilang + ' barang tidak ditemukan' : ''));
    SpreadsheetApp.flush();

    t.status = 'batal';
    t.catatan_batal = catatan;
    return sukses_({ transaksi: bentukTransaksi_(t, items.map(bentukItem_)), stok: stokBaru, ulang: false });
  } finally {
    lock.releaseLock();
  }
}

// ===== Uji.gs =====
/**
 * Alat untuk skrip uji ujung-ke-ujung (web/e2e). HANYA hidup di Sheet uji: Properti Skrip `MODE_UJI` harus bernilai `true`.
 * Di produksi dan demo properti itu tidak ada, jadi semua yang ada di berkas ini menolak bekerja.
 * Aksi `uji` (pemilik): data = {sub, ...}.
 *   surat   {hapus?}      email yang tertahan (kirimEmail_ menahan, tidak mengirim, selama MODE_UJI aktif)
 *   atur    {kunci,nilai} hanya terakhir_laporan dan terakhir_cadangan (memajukan jatuh tempo)
 *   pemicu  {}            jalankan pemicuBerkala() sekarang
 *   mentah  {kunci?}      isi mentah satu baris tab Pengaturan: tipe, teks, dan format sel (untuk mencari masalah format Sheets)
 *   setup   {}            jalankan setup() (migrasi struktur Sheet, aman diulang)
 *   jejakGaram {}         sidik jari garam PIN saat ini (untuk membuktikan garam diganti saat setup; bukan garamnya)
 *   ulangSetup {}         kembalikan Sheet ke keadaan sebelum setup (tanpa PIN, tanpa Kasir 1 dan barang) dan keluarkan kode setup
 *   setPinPemilik {pin}   pulihkan PIN pemilik uji
 *   modeDemo {nilai}      nyalakan atau matikan mode demo di Sheet uji (untuk uji masukDemo, resetDemo, dan batas tulis)
 *   prop    {nama,nilai}  atur Properti Skrip uji: hanya BATAS_DEMO_PER_JAM dan JAM_RESET_DEMO (nilai kosong = hapus)
 *   resetBatasDemo {}     nolkan hitungan penulisan demo jam ini
 *   isiBeban {jumlah,hari,hariIni,namaKasir?,barang:[{id,nama,harga_jual,harga_modal}]}  isi transaksi massal untuk uji beban
 *   laporan {tanggal}     isi ringkasHari_ (dasar email laporan) untuk satu tanggal, tanpa mengirim email
 *   ukur    {apa}         waktu eksekusi di server (ms) untuk dashboard, riwayat, laporan, totalShift, bacaTransaksi
 *   hitung  {tab, awalan, jenis?}  jumlah baris tab Barang atau BarangMasuk yang namanya berawalan `awalan` (harus berawalan "UJI "), BarangMasuk boleh disaring menurut jenis
 *   logAda  {aksi, berisi, peran?}  jumlah baris Log dengan aksi itu yang hasilnya memuat teks `berisi` (harus berawalan "UJI " atau memuat "UJI ")
 *   bersih  {}            kosongkan data uji (transaksi, shift, barang masuk, log, barang dan kasir berawalan "UJI ")
 */
var KUNCI_UJI_SURAT = 'UJI_SURAT';
var AWALAN_UJI = 'UJI ';
var MAKS_SURAT_UJI = 10;

function modeUji_() {
  return PropertiesService.getScriptProperties().getProperty('MODE_UJI') === 'true';
}

/** Dipanggil kirimEmail_: bila MODE_UJI aktif, simpan emailnya alih-alih mengirim. Mengembalikan true bila ditahan. */
function tahanEmailUji_(ke, subjek, teks) {
  if (!modeUji_()) return false;
  var props = PropertiesService.getScriptProperties();
  var daftar = [];
  try { daftar = JSON.parse(props.getProperty(KUNCI_UJI_SURAT) || '[]'); } catch (e) { daftar = []; }
  daftar.push({ ke: String(ke), subjek: String(subjek), teks: String(teks).slice(0, 6000), waktu: waktuIso_() });
  props.setProperty(KUNCI_UJI_SURAT, JSON.stringify(daftar.slice(-MAKS_SURAT_UJI)));
  return true;
}

function uji_(data, peran) {
  if (!modeUji_()) return galat_('Aksi tidak dikenal');
  var sub = data && data.sub;
  var props = PropertiesService.getScriptProperties();

  if (sub === 'surat') {
    var daftar = [];
    try { daftar = JSON.parse(props.getProperty(KUNCI_UJI_SURAT) || '[]'); } catch (e) { daftar = []; }
    if (data.hapus === true) props.deleteProperty(KUNCI_UJI_SURAT);
    return sukses_({ surat: daftar });
  }
  if (sub === 'atur') {
    if (['terakhir_laporan', 'terakhir_cadangan', 'terakhir_reset_demo'].indexOf(data.kunci) === -1) return galat_('Kunci tidak diizinkan');
    setPengaturan_(data.kunci, String(data.nilai === undefined ? '' : data.nilai));
    return sukses_({});
  }
  if (sub === 'pemicu') {
    pemicuBerkala();
    return sukses_({});
  }
  if (sub === 'mentah') {
    var sh = tab_('Pengaturan');
    var n = sh.getLastRow() - 1;
    var baris = n < 1 ? [] : sh.getRange(2, 1, n, 2).getValues();
    var fmt = n < 1 ? [] : sh.getRange(2, 2, n, 1).getNumberFormats();
    var hasil = [];
    baris.forEach(function (b, i) {
      var k = String(b[0]);
      if (/^hash_|^garam/.test(k)) return; // rahasia tidak ikut
      if (data.kunci && data.kunci !== k) return;
      hasil.push({ kunci: k, tipe: Object.prototype.toString.call(b[1]), teks: String(b[1]).slice(0, 60), format: fmt[i][0] });
    });
    return sukses_({ baris: hasil });
  }
  if (sub === 'modeDemo') {
    var lk = LockService.getScriptLock();
    if (!lk.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
    try {
      setPengaturan_('mode_demo', data.nilai === true ? 'true' : 'false');
      CacheService.getScriptCache().remove('demo_aktif');
      bersihkanPengguna_();
      return sukses_({});
    } finally {
      lk.releaseLock();
    }
  }
  if (sub === 'prop') {
    if (['BATAS_DEMO_PER_JAM', 'JAM_RESET_DEMO'].indexOf(data.nama) === -1) return galat_('Properti tidak diizinkan');
    if (data.nilai === '' || data.nilai === undefined || data.nilai === null) props.deleteProperty(data.nama);
    else props.setProperty(data.nama, String(data.nilai));
    return sukses_({});
  }
  if (sub === 'resetBatasDemo') {
    CacheService.getScriptCache().remove(kunciTulisDemo_());
    return sukses_({});
  }
  if (sub === 'isiBeban') return isiBebanUji_(data);
  if (sub === 'ukur') return ukurUji_(data);
  if (sub === 'laporan') {
    if (typeof data.tanggal !== 'string' || !RE_TANGGAL.test(data.tanggal)) return galat_('Tanggal tidak valid');
    return sukses_({ ringkas: ringkasHari_(data.tanggal) });
  }
  if (sub === 'setup') {
    setup(); // memperbarui struktur Sheet uji (kolom baru) seperti yang dilakukan pemilik saat memperbarui skrip
    return sukses_({ versi: VERSI_SKRIP });
  }
  if (sub === 'jejakGaram') return sukses_({ jejak: hashPin_('0', ambilPengaturan_().garam_pin).slice(0, 8) });
  if (sub === 'ulangSetup') return ulangSetupUji_();
  if (sub === 'setPinPemilik') {
    if (typeof data.pin !== 'string' || !/^\d{6}$/.test(data.pin)) return galat_('PIN harus 6 angka');
    var l = LockService.getScriptLock();
    if (!l.tryLock(20000)) return galat_('Server sibuk. Coba lagi.');
    try {
      setPengaturan_('hash_pin_pemilik', hashPin_(data.pin, ambilPengaturan_().garam_pin));
      var cache = CacheService.getScriptCache();
      cache.remove('salah_pemilik'); cache.remove('tahan_pemilik'); cache.remove('siklus_pemilik');
      bersihkanPengguna_();
      return sukses_({});
    } finally {
      l.releaseLock();
    }
  }
  if (sub === 'hitung') {
    var awalan = String(data.awalan || AWALAN_UJI);
    if (awalan.indexOf(AWALAN_UJI) !== 0) return galat_('Awalan harus berawalan UJI');
    var tabH = data.tab === 'BarangMasuk' ? 'BarangMasuk' : 'Barang';
    var kolomN = tabH === 'Barang' ? 'nama' : 'nama_barang';
    var jumlah = bacaTabel_(tabH).baris.filter(function (b) {
      return String(b[kolomN]).indexOf(awalan) === 0 && (!data.jenis || String(b.jenis) === String(data.jenis));
    }).length;
    return sukses_({ jumlah: jumlah });
  }
  if (sub === 'logAda') {
    var berisi = String(data.berisi || '');
    if (berisi.indexOf(AWALAN_UJI) === -1) return galat_('Teks harus memuat UJI');
    var nLog = bacaTabel_('Log').baris.filter(function (r) {
      return String(r.aksi) === String(data.aksi) && String(r.hasil).indexOf(berisi) !== -1 && (!data.peran || String(r.peran) === String(data.peran));
    }).length;
    return sukses_({ jumlah: nLog });
  }
  if (sub === 'bersih') return sukses_(bersihUji_());
  return galat_('Sub-aksi tidak dikenal');
}

function bersihUji_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var ringkas = {};
    ['Transaksi', 'ItemTransaksi', 'Shift', 'BarangMasuk', 'Log'].forEach(function (n) {
      ringkas[n] = kosongkanTab_(n, function () { return true; });
    });
    ringkas.Barang = kosongkanTab_('Barang', function (b) { return String(b.nama).indexOf(AWALAN_UJI) === 0; });
    ringkas.Kasir = kosongkanTab_('Kasir', function (b) { return String(b.nama).indexOf(AWALAN_UJI) === 0 || String(b.nama) === NAMA_KASIR_DEMO; });
    var props = PropertiesService.getScriptProperties();
    props.getKeys().forEach(function (k) {
      // peringatan_*: daftar yang sudah diperingatkan hari ini; coba_*: pembatas percobaan per hari (MAKS_PERCOBAAN)
      if (k.indexOf('peringatan_') === 0 || k.indexOf('coba_') === 0) props.deleteProperty(k);
    });
    props.deleteProperty(KUNCI_UJI_SURAT);
    props.deleteProperty(KUNCI_CEK_STOK);
    setPengaturan_('terakhir_laporan', '');
    setPengaturan_('terakhir_cadangan', '');
    bersihkanDashboard_();
    bersihkanPengguna_();
    SpreadsheetApp.flush();
    return ringkas;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Uji beban: tulis `jumlah` transaksi (selesai, tunai 70% dan QRIS 30%) dengan 1 sampai 4 item, urut waktu dari yang
 * terlama (seperti data nyata). `hariIni` transaksi jatuh hari ini, sisanya merata pada hari-hari sebelumnya sampai `hari`
 * hari ke belakang. `terlambat` transaksi tambahan bertanggal 1 sampai 3 hari lalu (batas 72 jam penjualan antrean)
 * ditulis PALING AKHIR (meniru penjualan antrean yang dikirim belakangan, sehingga urutan baris tidak murni menurut waktu). Tiap hari
 * punya satu shift yang sudah ditutup dengan angka yang cocok. Ditulis langsung ke tab (bukan lewat buatTransaksi, supaya
 * cepat). Stok barang tidak diubah. Mengembalikan angka KEBENARAN per tanggal ({jumlah, omzet, untung, tunai, qris}) yang
 * dihitung dari data yang ditulis, bukan dari kode pembaca. Data bisa dibuang dengan `bersih`.
 */
function isiBebanUji_(data) {
  var jumlah = parseInt(data.jumlah, 10), hari = parseInt(data.hari, 10), hariIni = parseInt(data.hariIni, 10);
  var terlambat = parseInt(data.terlambat || 0, 10);
  var barang = (data.barang || []).filter(function (b) { return b && b.id && b.harga_jual > 0; });
  if (!(jumlah > 0 && jumlah <= 20000) || !(hari >= 1 && hari <= 400) || !(hariIni >= 0 && hariIni <= jumlah) || !(terlambat >= 0 && terlambat <= 500) || !barang.length) {
    return galat_('Parameter isiBeban tidak valid');
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return galat_('Server sibuk. Coba lagi.');
  try {
    var mulai = Date.now();
    var idKasir = Utilities.getUuid();
    var namaKasir = typeof data.namaKasir === 'string' && data.namaKasir.length > 0 && data.namaKasir.length <= 30 ? data.namaKasir : 'UJI Beban';
    var hariAwal = hariIni_();
    var perHari = [hariIni]; // indeks = berapa hari lalu
    var sisa = jumlah - hariIni;
    var hariLain = Math.max(hari - 1, 1);
    for (var d = 1; d < hari; d++) perHari.push(Math.floor(sisa / hariLain) + (d <= sisa % hariLain ? 1 : 0));
    if (hari === 1) perHari[0] += sisa;
    var jangkauanLambat = Math.min(hari - 1, 3);
    var lambatPerHari = {};
    for (var q = 0; q < terlambat && jangkauanLambat >= 1; q++) {
      var hh = 1 + Math.floor(Math.random() * jangkauanLambat);
      lambatPerHari[hh] = (lambatPerHari[hh] || 0) + 1;
    }

    var kebenaran = {};
    var idShiftHari = {};
    var daftarHari = [];
    for (var h0 = perHari.length - 1; h0 >= 0; h0--) daftarHari.push(h0); // terlama dulu
    var barisT = [], barisI = [], barisLambatT = [], barisLambatI = [], barisS = [];
    daftarHari.forEach(function (h) {
      var tgl = geserTanggal_(hariAwal, -h);
      idShiftHari[tgl] = Utilities.getUuid();
      kebenaran[tgl] = { jumlah: 0, omzet: 0, untung: 0, tunai: 0, qris: 0 };
      var menit = [];
      var total0 = perHari[h] + (lambatPerHari[h] || 0);
      for (var i = 0; i < total0; i++) menit.push({ m: 480 + Math.floor(Math.random() * 780), lambat: i >= perHari[h] });
      menit.sort(function (a, b) { return a.m - b.m; });
      menit.forEach(function (x, n) {
        var jam = ('0' + Math.floor(x.m / 60)).slice(-2), men = ('0' + (x.m % 60)).slice(-2), dtk = ('0' + Math.floor(Math.random() * 60)).slice(-2);
        var id = Utilities.getUuid();
        var nomor = 'TRX-' + tgl.replace(/-/g, '') + '-' + ('0000' + (n + 1)).slice(-4);
        var banyak = 1 + Math.floor(Math.random() * 4), total = 0, modalTotal = 0;
        var itemBaris = [];
        for (var k = 0; k < banyak; k++) {
          var b = barang[Math.floor(Math.random() * barang.length)];
          var qty = 1 + Math.floor(Math.random() * 3);
          total += b.harga_jual * qty;
          modalTotal += (b.harga_modal || 0) * qty;
          itemBaris.push([id, b.id, b.nama, qty, b.harga_jual, b.harga_modal || 0]);
        }
        var qris = Math.random() < 0.3;
        var diterima = qris ? total : Math.ceil(total / 1000) * 1000;
        var baris = [id, nomor, tgl + 'T' + jam + ':' + men + ':' + dtk + '+07:00', namaKasir, total, diterima, diterima - total, 'selesai', '', qris ? 'qris' : 'tunai', idKasir, idShiftHari[tgl], 'langsung'];
        var kb = kebenaran[tgl];
        kb.jumlah += 1; kb.omzet += total; kb.untung += total - modalTotal;
        if (qris) kb.qris += total; else kb.tunai += total;
        if (x.lambat) { barisLambatT.push(baris); itemBaris.forEach(function (r) { barisLambatI.push(r); }); }
        else { barisT.push(baris); itemBaris.forEach(function (r) { barisI.push(r); }); }
      });
      var kb2 = kebenaran[tgl];
      barisS.push([idShiftHari[tgl], idKasir, namaKasir, tgl + 'T07:50:00+07:00', tgl + 'T21:30:00+07:00', 100000, kb2.tunai, kb2.qris, 100000 + kb2.tunai, 0, '', 'tutup', namaKasir]);
    });
    tulisBlok_('Transaksi', barisT.concat(barisLambatT));
    tulisBlok_('ItemTransaksi', barisI.concat(barisLambatI));
    tulisBlok_('Shift', barisS);
    bersihkanDashboard_();
    SpreadsheetApp.flush();
    return sukses_({ transaksi: barisT.length + barisLambatT.length, item: barisI.length + barisLambatI.length, terlambat: barisLambatT.length, ms: Date.now() - mulai, kebenaran: kebenaran });
  } finally {
    lock.releaseLock();
  }
}

/** Tulis baris di bawah data terakhir per blok 2000 baris, memperluas kisi Sheet bila perlu. */
function tulisBlok_(nama, baris) {
  var sh = tab_(nama);
  var lebar = SKEMA[nama].length;
  for (var i = 0; i < baris.length; i += 2000) {
    var blok = baris.slice(i, i + 2000);
    var awal = sh.getLastRow() + 1;
    var perlu = awal + blok.length - 1;
    if (sh.getMaxRows() < perlu) sh.insertRowsAfter(sh.getMaxRows(), perlu - sh.getMaxRows());
    sh.getRange(awal, 1, blok.length, lebar).setValues(blok);
  }
}

/** Waktu eksekusi di server (ms) satu pekerjaan berat, tanpa jaringan dan tanpa cache. */
function ukurUji_(data) {
  var apa = data && data.apa;
  var pemilik = { id: 'pemilik', nama: 'Pemilik', peran: 'pemilik' };
  var mulai = Date.now();
  var hasil = {};
  if (apa === 'dashboard') {
    bersihkanDashboard_();
    var r = dashboard_({});
    hasil.ok = r.ok;
  } else if (apa === 'riwayat') {
    var t = daftarTransaksi_({ tanggal: hariIni_() }, 'pemilik', pemilik);
    hasil.jumlah = t.ok ? t.data.transaksi.length : 0;
  } else if (apa === 'laporan') {
    hasil.jumlah = ringkasHari_(hariIni_()).jumlah;
  } else if (apa === 'totalShift') {
    var semuaShift = bacaTabel_('Shift').baris.filter(function (s) { return s.id; });
    hasil.jumlah = Object.keys(totalPerShift_(semuaShift.slice(-3))).length; // tiga shift terakhir (yang dibuka layar Shift)
  } else if (apa === 'rincian') {
    // Rincian waktu pembacaan Transaksi: di mana waktu habis.
    var sh = tab_('Transaksi');
    var n = sh.getLastRow() - 1;
    var t0 = Date.now();
    var kol = sh.getRange(2, 3, n, 1).getValues();
    hasil.msBacaKolomWaktu = Date.now() - t0;
    var nDate = 0;
    for (var i = 0; i < n; i++) if (Object.prototype.toString.call(kol[i][0]) === '[object Date]') nDate++;
    hasil.barisData = n;
    hasil.sebagaiTanggal = nDate;
    t0 = Date.now();
    for (var j = 0; j < n; j++) teksWaktu_(kol[j][0]);
    hasil.msTeksWaktu = Date.now() - t0;
    t0 = Date.now();
    var blok = bacaTransaksiRentang_(geserTanggal_(hariIni_(), -29), hariIni_());
    hasil.msBlok30Hari = Date.now() - t0;
    hasil.barisBlok = blok.baris.length;
    t0 = Date.now();
    bacaTabel_('Barang');
    hasil.msBarang = Date.now() - t0;
    t0 = Date.now();
    var idk = tab_('ItemTransaksi').getRange(2, 1, tab_('ItemTransaksi').getLastRow() - 1, 1).getValues();
    hasil.msKolomIdItem = Date.now() - t0;
    hasil.barisItem = idk.length;
  } else if (apa === 'daftarShiftHariIni') {
    daftarShift_({});
  } else if (apa === 'bacaTransaksi') {
    hasil.jumlah = bacaTabel_('Transaksi').baris.length;
  } else {
    return galat_('Pekerjaan tidak dikenal');
  }
  hasil.ms = Date.now() - mulai;
  return sukses_(hasil);
}
