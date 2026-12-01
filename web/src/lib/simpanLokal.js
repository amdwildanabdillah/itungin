// Penyimpanan lokal di HP (IndexedDB lewat idb-keyval). Satu kunci per entri, supaya beberapa tab tidak saling menimpa.
// Antarmuka yang sama punya versi memori untuk pengujian dan sebagai cadangan bila IndexedDB tidak tersedia.
import { createStore, del, get, keys, set, update } from 'idb-keyval'

export const AWALAN = { antrean: 'antrean:', barang: 'cache:barang', qris: 'cache:qris', shift: 'cache:shift:' }

const polos = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)))

function bungkus(operasi) {
  return {
    ambil: (k) => operasi.get(k),
    // Salinan polos: objek reaktif (Proxy) Vue tidak bisa dikloning IndexedDB.
    simpan: (k, v) => operasi.set(k, polos(v)),
    // Baca-ubah-tulis atomik per kunci. fn menerima nilai lama (atau undefined); mengembalikan nilai baru.
    perbarui: (k, fn) => operasi.update(k, fn),
    hapus: (k) => operasi.del(k),
    async kunci(awalan = '') {
      return (await operasi.keys()).filter((k) => typeof k === 'string' && k.startsWith(awalan))
    },
    async semua(awalan = '') {
      const ks = await this.kunci(awalan)
      const nilai = await Promise.all(ks.map((k) => operasi.get(k)))
      return nilai.filter((v) => v !== undefined)
    },
    async hapusAwalan(awalan) {
      await Promise.all((await this.kunci(awalan)).map((k) => operasi.del(k)))
    },
  }
}

export function penyimpananMemori() {
  const peta = new Map()
  return bungkus({
    get: async (k) => peta.get(k),
    set: async (k, v) => void peta.set(k, structuredClone(v)), // meniru IndexedDB: objek reaktif (Proxy) akan gagal dikloning
    update: async (k, fn) => void peta.set(k, structuredClone(fn(peta.get(k)))),
    del: async (k) => void peta.delete(k),
    keys: async () => [...peta.keys()],
  })
}

export function penyimpananIndexedDB(namaDb = 'kasir-pintar', namaStore = 'data') {
  const gudang = createStore(namaDb, namaStore)
  return bungkus({
    get: (k) => get(k, gudang),
    set: (k, v) => set(k, v, gudang),
    update: (k, fn) => update(k, fn, gudang),
    del: (k) => del(k, gudang),
    keys: () => keys(gudang),
  })
}

// Memeriksa IndexedDB benar-benar bisa ditulis (mode privat sebagian peramban menolaknya).
export async function indexedDBTersedia() {
  try {
    if (typeof indexedDB === 'undefined') return false
    const p = penyimpananIndexedDB()
    await p.simpan('cek', 1)
    await p.hapus('cek')
    return true
  } catch {
    return false
  }
}
