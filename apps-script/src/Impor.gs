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
