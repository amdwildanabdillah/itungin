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
