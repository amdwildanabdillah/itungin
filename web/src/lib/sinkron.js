// Pengirim antrean ke server. Semua ketergantungan dimasukkan lewat parameter supaya bisa diuji tanpa jaringan:
// penyimpanan (antarmuka simpanLokal), kirim (panggilan ke buatTransaksi), akunId, dan sekarang.
import { AWALAN } from './simpanLokal'
import {
  MAKS_PERCOBAAN_SEMENTARA, STATUS, bentukPermintaan, jedaCoba, klasifikasiGalat, pesanTolak, siapKirim, urutFifo,
} from './antrean'

export function buatSinkron({ penyimpanan, kirim, akunId, sekarang = () => Date.now(), saatSukses = () => {}, saatUbah = () => {}, saatToken = () => {} }) {
  let berjalan = null

  const kunci = (e) => AWALAN.antrean + e.id
  const ubah = async (e, perubahan) => {
    const baru = { ...e, ...perubahan }
    await penyimpanan.simpan(kunci(e), baru)
    saatUbah(baru)
    return baru
  }

  // Jeda berlaku untuk SELURUH antrean akun itu, bukan hanya entri yang gagal: kalau tidak, putaran berikutnya langsung
  // mencoba entri sesudahnya dan urutan FIFO terbalik, atau server dihujani permintaan saat sedang bermasalah.
  async function tundaSemua(akun, sampaiMs) {
    for (const x of await penyimpanan.semua(AWALAN.antrean)) {
      if (x.akun_id === akun && x.status === STATUS.MENUNGGU) await ubah(x, { coba_lagi_ms: sampaiMs })
    }
  }

  async function putaran() {
    const akun = akunId()
    if (!akun) return { terkirim: 0, ditolak: 0, berhenti: 'tanpa-akun' }
    // Entri yang tertinggal "mengirim" (aplikasi dimatikan di tengah kirim) kembali menunggu; kirim ulang aman (id sama).
    for (const e of await penyimpanan.semua(AWALAN.antrean)) {
      if (e.status === STATUS.MENGIRIM) await ubah(e, { status: STATUS.MENUNGGU })
    }
    const hasil = { terkirim: 0, ditolak: 0, berhenti: '' }
    const daftar = urutFifo((await penyimpanan.semua(AWALAN.antrean)).filter((e) => siapKirim(e, sekarang(), akun)))
    for (const awal of daftar) {
      let e = await ubah(awal, { status: STATUS.MENGIRIM })
      const r = await kirim(bentukPermintaan(e))
      if (r.ok) {
        await penyimpanan.hapus(kunci(e))
        hasil.terkirim++
        saatSukses(e, r.data)
        continue
      }
      const kelas = klasifikasiGalat(r)
      if (kelas === 'jaringan' || kelas === 'token') {
        // Jaringan putus atau token habis: sisanya akan gagal juga. Berhenti; entri tetap menunggu dan tidak hilang.
        await ubah(e, { status: STATUS.MENUNGGU, percobaan: e.percobaan + 1 })
        await tundaSemua(akun, kelas === 'jaringan' ? sekarang() + jedaCoba(e.percobaan + 1) : 0)
        if (kelas === 'token') saatToken()
        hasil.berhenti = kelas
        return hasil
      }
      if (kelas === 'sementara') {
        const percobaan = e.percobaan + 1
        if (percobaan >= MAKS_PERCOBAAN_SEMENTARA) {
          await ubah(e, { status: STATUS.DITOLAK, percobaan, galat: `Server gagal berulang kali: ${r.galat || 'galat'}`, kode: 'galat' })
          hasil.ditolak++
          continue
        }
        await ubah(e, { status: STATUS.MENUNGGU, percobaan })
        await tundaSemua(akun, sekarang() + jedaCoba(percobaan))
        hasil.berhenti = 'sementara'
        return hasil
      }
      await ubah(e, { status: STATUS.DITOLAK, galat: pesanTolak(r), kode: r.data?.kode || 'tolak' })
      hasil.ditolak++
    }
    return hasil
  }

  return {
    // Satu putaran pada satu waktu: panggilan yang datang saat sedang berjalan ikut menunggu hasil yang sama.
    jalankan() {
      if (!berjalan) berjalan = putaran().finally(() => (berjalan = null))
      return berjalan
    },
  }
}
