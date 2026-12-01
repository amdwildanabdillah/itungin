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
