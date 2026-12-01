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
