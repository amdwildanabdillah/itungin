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
