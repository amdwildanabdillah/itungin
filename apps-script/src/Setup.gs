/**
 * Setup. Jalankan `setup` dari editor Apps Script. AMAN dijalankan ulang:
 * - tab yang sudah ada tidak dikosongkan dan datanya tidak diubah;
 * - kunci Pengaturan yang sudah ada (termasuk garam_pin dan kedua hash PIN) tidak ditimpa;
 * - PIN_AWAL_* tidak wajib ada bila kedua hash sudah ada;
 * - format teks diterapkan juga ke tab yang sudah ada.
 *
 * PIN awal dibaca dari Script Properties PIN_AWAL_KASIR dan PIN_AWAL_PEMILIK (6 angka, beda satu sama lain),
 * diubah jadi hash, lalu kedua properti itu dihapus. PIN tidak pernah ditulis di kode atau log.
 */

var SKEMA = {
  Barang: ['id', 'nama', 'kategori', 'satuan', 'harga_jual', 'harga_modal', 'stok', 'batas_minimum', 'aktif', 'dibuat', 'diubah', 'kode'],
  Transaksi: ['id', 'nomor', 'waktu', 'kasir', 'total', 'diterima', 'kembalian', 'status', 'catatan_batal', 'metode', 'id_kasir', 'id_shift', 'sumber'],
  ItemTransaksi: ['id_transaksi', 'id_barang', 'nama_barang', 'jumlah', 'harga_jual', 'harga_modal'],
  BarangMasuk: ['id', 'waktu', 'id_barang', 'nama_barang', 'jumlah', 'harga_modal', 'oleh', 'jenis', 'alasan', 'stok_sebelum', 'stok_sesudah'],
  Kasir: ['id', 'nama', 'hash_pin', 'garam', 'aktif', 'dibuat', 'diubah'],
  Shift: ['id', 'id_kasir', 'nama_kasir', 'buka', 'tutup', 'modal_awal', 'tunai_sistem', 'qris_sistem', 'tunai_hitung', 'selisih', 'catatan', 'status', 'ditutup_oleh'],
  Pengaturan: ['kunci', 'nilai'],
  Log: ['waktu', 'aksi', 'peran', 'hasil']
};

// Kolom yang dipaksa berformat teks supaya Sheets tidak mengubah waktu ISO atau id jadi tanggal/angka.
var KOLOM_TEKS = {
  Barang: ['id', 'nama', 'kategori', 'satuan', 'dibuat', 'diubah', 'kode'],
  Transaksi: ['id', 'nomor', 'waktu', 'kasir', 'status', 'catatan_batal', 'metode', 'id_kasir', 'id_shift', 'sumber'],
  Kasir: ['id', 'nama', 'hash_pin', 'garam', 'dibuat', 'diubah'],
  Shift: ['id', 'id_kasir', 'nama_kasir', 'buka', 'tutup', 'catatan', 'status', 'ditutup_oleh'],
  ItemTransaksi: ['id_transaksi', 'id_barang', 'nama_barang'],
  BarangMasuk: ['id', 'waktu', 'id_barang', 'nama_barang', 'oleh', 'jenis', 'alasan'],
  Log: ['waktu', 'aksi', 'peran', 'hasil']
};

// Naikkan bersama "version" di web/package.json pada setiap rilis (docs/04-teknis.md, "Versi dan pembaruan klien").
var VERSI_SKRIP = '0.10.0';

var PENGATURAN_AWAL = {
  nama_usaha: 'Itungin',
  logo_url: '',
  email_pemilik: '',
  jam_laporan: '21:00',
  nomor_wa: '',
  versi_skrip: VERSI_SKRIP,
  mode_demo: 'false',
  jenis_demo: '',
  terakhir_reset_demo: '',
  zona_waktu: 'Asia/Jakarta',
  terakhir_cadangan: '',
  terakhir_laporan: '',
  qris_diperbarui: ''
};

function setup() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ss.setSpreadsheetTimeZone(ZONA);

    Object.keys(SKEMA).forEach(function (nama) {
      var sh = ss.getSheetByName(nama);
      if (!sh) sh = ss.insertSheet(nama);
      var kolom = SKEMA[nama];
      if (sh.getLastRow() === 0) {
        sh.getRange(1, 1, 1, kolom.length).setValues([kolom]).setFontWeight('bold');
        sh.setFrozenRows(1);
      } else {
        lengkapiHeader_(sh, kolom); // tab lama: hanya mengisi sel header yang masih kosong (kolom baru di ujung)
      }
    });

    // Format teks untuk kolom id/nomor/waktu. Hanya mengubah format sel, bukan isinya.
    Object.keys(KOLOM_TEKS).forEach(function (nama) {
      var sh = ss.getSheetByName(nama);
      KOLOM_TEKS[nama].forEach(function (k) {
        var c = SKEMA[nama].indexOf(k) + 1;
        sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@');
      });
    });

    // Pengaturan berisi hash dan jam: paksa teks supaya Sheets tidak mengubahnya jadi angka atau waktu.
    tab_('Pengaturan').getRange('A:B').setNumberFormat('@');

    var ada = ambilPengaturan_();
    Object.keys(PENGATURAN_AWAL).forEach(function (k) {
      if (!ada.hasOwnProperty(k)) setPengaturan_(k, PENGATURAN_AWAL[k]);
    });
    if (!ada.garam_pin) {
      // Garam baru akan membuat hash PIN yang ada tidak pernah cocok. Jangan diam-diam membuatnya.
      if (ada.hash_pin_kasir || ada.hash_pin_pemilik) {
        throw new Error('garam_pin hilang padahal hash PIN ada. Pulihkan garam_pin dari cadangan sebelum setup.');
      }
      setPengaturan_('garam_pin', Utilities.getUuid() + Utilities.getUuid());
    }

    setPengaturan_('versi_skrip', VERSI_SKRIP); // selalu mengikuti kode yang dijalankan
    aturPinAwal_();
    var kasir1 = migrasiKasir_();
    bersihkanPengguna_();

    // Hapus tab bawaan kosong ("Sheet1"/"Lembar1") bila ada, sisanya jangan disentuh.
    ss.getSheets().forEach(function (sh) {
      if (/^(Sheet1|Lembar1|Sheet 1)$/.test(sh.getName()) && sh.getLastRow() === 0 && ss.getSheets().length > 1) {
        ss.deleteSheet(sh);
      }
    });
    var pemicu = pasangPemicu_();
    catatLog_('setup', '', 'selesai, pemicu ' + pemicu + ', kasir ' + kasir1);
  } finally {
    lock.releaseLock();
  }
}

/** Isi sel header yang kosong. Header yang sudah terisi tidak pernah diubah. */
function lengkapiHeader_(sh, kolom) {
  var r = sh.getRange(1, 1, 1, kolom.length);
  var v = r.getValues()[0];
  var ubah = false;
  for (var i = 0; i < kolom.length; i++) {
    if (String(v[i]) === '') {
      v[i] = kolom[i];
      ubah = true;
    }
  }
  if (ubah) r.setValues([v]).setFontWeight('bold');
}

/**
 * Migrasi M6: PIN kasir bersama yang lama menjadi akun "Kasir 1" (hash dan garam yang sama, jadi PIN lama tetap
 * berlaku). Hanya berjalan bila tab Kasir masih kosong, jadi aman dijalankan ulang.
 */
function migrasiKasir_() {
  if (bacaTabel_('Kasir').baris.length) return 'sudah ada';
  var p = ambilPengaturan_();
  if (!p.hash_pin_kasir || !p.garam_pin) return 'tanpa PIN lama';
  var sh = tab_('Kasir');
  var waktu = waktuIso_();
  var baris = [Utilities.getUuid(), 'Kasir 1', p.hash_pin_kasir, p.garam_pin, true, waktu, waktu];
  sh.getRange(sh.getLastRow() + 1, 1, 1, baris.length).setValues([baris]);
  return 'Kasir 1 dibuat';
}

function aturPinAwal_() {
  var props = PropertiesService.getScriptProperties();
  var kasir = props.getProperty('PIN_AWAL_KASIR');
  var pemilik = props.getProperty('PIN_AWAL_PEMILIK');
  var p = ambilPengaturan_();
  var sudahAda = !!(p.hash_pin_kasir && p.hash_pin_pemilik);

  if (sudahAda) {
    // Hash yang ada tidak pernah ditimpa. Properti PIN yang tersisa (bila ada) dihapus saja.
    if (kasir !== null) props.deleteProperty('PIN_AWAL_KASIR');
    if (pemilik !== null) props.deleteProperty('PIN_AWAL_PEMILIK');
    return;
  }

  if (!kasir && !pemilik) {
    // Pemasangan lewat layar /setup: tidak perlu PIN awal. Kode sekali pakai dibuat (bila belum ada) dan ditampilkan di Log.
    buatKodeSetup_(false);
    return;
  }
  if (!kasir || !pemilik) {
    throw new Error('PIN awal belum lengkap. Isi KEDUA PIN_AWAL_KASIR dan PIN_AWAL_PEMILIK di Properti Skrip, atau kosongkan keduanya dan pakai kode setup.');
  }
  var ok = /^\d{6}$/;
  if (!ok.test(kasir) || !ok.test(pemilik)) {
    throw new Error('PIN awal harus 6 angka (kedua properti).');
  }
  if (kasir === pemilik) {
    throw new Error('PIN kasir dan PIN pemilik tidak boleh sama.');
  }
  setPengaturan_('hash_pin_kasir', hashPin_(kasir, p.garam_pin));
  setPengaturan_('hash_pin_pemilik', hashPin_(pemilik, p.garam_pin));
  props.deleteProperty('PIN_AWAL_KASIR');
  props.deleteProperty('PIN_AWAL_PEMILIK');
}

/**
 * Isi barang contoh toko untuk uji dari editor. Hanya berjalan bila tab Barang masih kosong,
 * jadi tidak pernah menimpa data. Data contoh lain (warkop) lewat layar /setup (lihat Contoh.gs).
 */
function isiContohBarang() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (tab_('Barang').getLastRow() > 1) {
      throw new Error('Tab Barang sudah berisi data. Tidak ada yang diubah.');
    }
    var n = isiContoh_('toko');
    catatLog_('isiContohBarang', '', n + ' barang');
  } finally {
    lock.releaseLock();
  }
}
