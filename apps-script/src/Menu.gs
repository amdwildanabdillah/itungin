/**
 * Menu "Itungin" di Google Sheet, supaya pemilik yang memasang sendiri (Make a copy) tidak perlu membuka editor skrip.
 * onOpen adalah pemicu sederhana: hanya membuat menu. Pekerjaannya baru jalan (dan meminta izin) saat item dipilih.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Itungin')
    .addItem('1. Siapkan pemasangan (tampilkan kode setup)', 'menuSiapkan')
    .addItem('Tentang (versi)', 'menuVersi')
    .addToUi();
}

/**
 * Status pemasangan untuk menu: {dipasang, kode?}. Menjalankan `setup` (aman diulang), lalu bila PIN pemilik belum ada,
 * membuat kode setup baru (kode lama tidak berlaku lagi).
 */
function infoPasang_() {
  setup();
  if (ambilPengaturan_().hash_pin_pemilik) return { dipasang: true };
  return { dipasang: false, kode: siapkanSetup() };
}

function menuSiapkan() {
  var ui = SpreadsheetApp.getUi();
  var info = infoPasang_();
  if (info.dipasang) {
    ui.alert('Itungin sudah dipasang', 'PIN pemilik sudah ada, jadi tidak ada kode setup baru. Bila lupa PIN pemilik, lihat panduan.', ui.ButtonSet.OK);
    return;
  }
  ui.alert(
    'Kode setup Itungin',
    'Kode setup: ' + info.kode + '\n\nLangkah berikutnya: Deploy skrip ini sebagai web app, pasang aplikasinya, lalu buka halaman Setup dan isi kode ini. ' +
      'Kode hanya berlaku sekali dan hilang setelah dipakai (lihat panduan pasang mandiri).',
    ui.ButtonSet.OK
  );
}

function menuVersi() {
  SpreadsheetApp.getUi().alert('Itungin', 'Versi skrip: ' + VERSI_SKRIP + '\nDibuat oleh Vixel Creative (lisensi MIT).', SpreadsheetApp.getUi().ButtonSet.OK);
}
