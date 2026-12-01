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
