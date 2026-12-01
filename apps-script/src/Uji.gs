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
