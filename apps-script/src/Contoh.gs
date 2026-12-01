/**
 * Template data contoh. nama, kategori, satuan, harga_jual, harga_modal, stok, batas_minimum.
 * Uang bilangan bulat; harga modal selalu di bawah harga jual. Dipakai setup pertama kali dan (nanti) mode demo.
 */
var CONTOH_BARANG = {
  toko: [
    ['Mi Instan Goreng', 'Makanan', 'bungkus', 3500, 2900, 40, 10],
    ['Mi Instan Soto', 'Makanan', 'bungkus', 3300, 2800, 40, 10],
    ['Roti Tawar', 'Makanan', 'bungkus', 16000, 13500, 4, 5],
    ['Telur Ayam', 'Sembako', 'butir', 2500, 2200, 60, 12],
    ['Beras 1 kg', 'Sembako', 'kg', 14000, 12500, 25, 5],
    ['Gula Pasir 1 kg', 'Sembako', 'kg', 17000, 15500, 20, 5],
    ['Minyak Goreng 1 L', 'Sembako', 'botol', 18000, 16500, 15, 4],
    ['Kopi Sachet', 'Minuman', 'sachet', 1500, 1200, 80, 20],
    ['Teh Botol', 'Minuman', 'botol', 5000, 3800, 30, 6],
    ['Air Mineral 600 ml', 'Minuman', 'botol', 3500, 2500, 48, 12],
    ['Susu Kental Manis', 'Minuman', 'kaleng', 12500, 10500, 0, 3],
    ['Sabun Mandi', 'Kebersihan', 'pcs', 4500, 3600, 18, 5],
    ['Deterjen Sachet', 'Kebersihan', 'sachet', 1500, 1100, 50, 10]
  ],
  warkop: [
    ['Kopi Hitam', 'Minuman', 'gelas', 5000, 1500, 100, 20],
    ['Kopi Susu', 'Minuman', 'gelas', 8000, 3000, 80, 15],
    ['Teh Manis Panas', 'Minuman', 'gelas', 4000, 1000, 100, 20],
    ['Es Teh Manis', 'Minuman', 'gelas', 5000, 1200, 100, 20],
    ['Susu Jahe', 'Minuman', 'gelas', 7000, 2500, 40, 10],
    ['Air Mineral 600 ml', 'Minuman', 'botol', 4000, 2500, 48, 12],
    ['Mi Rebus Telur', 'Makanan', 'porsi', 12000, 7500, 30, 8],
    ['Mi Goreng Telur', 'Makanan', 'porsi', 13000, 8000, 30, 8],
    ['Nasi Telur', 'Makanan', 'porsi', 12000, 7000, 25, 6],
    ['Roti Bakar Cokelat', 'Makanan', 'porsi', 10000, 5500, 20, 5],
    ['Pisang Goreng', 'Gorengan', 'buah', 2000, 900, 60, 15],
    ['Tahu Isi', 'Gorengan', 'buah', 2000, 900, 50, 15],
    ['Tempe Mendoan', 'Gorengan', 'buah', 2000, 800, 4, 15],
    ['Kerupuk', 'Camilan', 'bungkus', 1000, 600, 80, 20]
  ],
  kosong: []
};

var JENIS_USAHA = ['toko', 'warkop', 'kosong'];

/**
 * Kode contoh untuk mode demo: EAN-13 berawalan 200 (rentang "pemakaian dalam toko" yang tidak pernah dipakai produk sungguhan),
 * sehingga tidak bentrok dengan barcode kemasan asli dan sah dibaca pemindai (angka pemeriksa dihitung). Satu barang satu kode.
 * Barang ke-`urut` (mulai 1) pada jenis usaha `jenis`: 200 + 1 digit jenis + 8 digit urutan + angka pemeriksa.
 */
function kodeContoh_(jenis, urut) {
  var digit = String(JENIS_USAHA.indexOf(jenis) + 1);
  var isi = '200' + digit + ('00000000' + urut).slice(-8);
  var jumlah = 0;
  for (var i = 0; i < 12; i++) jumlah += Number(isi.charAt(i)) * (i % 2 === 0 ? 1 : 3);
  return isi + String((10 - (jumlah % 10)) % 10);
}

/**
 * Isi barang contoh sesuai jenis. Hanya bila tab Barang masih kosong (tidak pernah menimpa data).
 * `denganKode` (mode demo): tiap barang diberi satu kode contoh (kodeContoh_) supaya demo bisa memindai lembar label.
 * Pemanggil memegang LockService. Mengembalikan jumlah barang yang diisi (0 bila kosong atau sudah ada isinya).
 */
function isiContoh_(jenis, denganKode) {
  var contoh = CONTOH_BARANG[jenis];
  if (!contoh || !contoh.length) return 0;
  var sh = tab_('Barang');
  if (sh.getLastRow() > 1) return 0;
  var sekarang = waktuIso_();
  var baris = contoh.map(function (c, i) {
    return [Utilities.getUuid(), c[0], c[1], c[2], c[3], c[4], c[5], c[6], true, sekarang, sekarang, denganKode ? kodeContoh_(jenis, i + 1) : ''];
  });
  if (denganKode) sh.getRange(2, SKEMA.Barang.indexOf('kode') + 1, baris.length, 1).setNumberFormat('@'); // supaya "2001..." tetap teks
  sh.getRange(2, 1, baris.length, SKEMA.Barang.length).setValues(baris);
  return baris.length;
}
