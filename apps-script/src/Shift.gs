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
