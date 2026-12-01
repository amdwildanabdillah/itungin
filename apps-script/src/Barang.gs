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
