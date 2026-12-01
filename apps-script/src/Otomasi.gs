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
