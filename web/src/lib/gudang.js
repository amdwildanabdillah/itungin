// Penyimpanan lokal bersama: IndexedDB bila bisa ditulis, selain itu memori (antrean lalu tidak bisa dipakai, dan
// dialog Bayar jatuh ke jalur langsung ke server). `penyimpanan` adalah ikatan hidup: berubah setelah siapkanGudang().
import { indexedDBTersedia, penyimpananIndexedDB, penyimpananMemori } from './simpanLokal'

export let penyimpanan = penyimpananMemori()
export let persisten = false

let janji = null
export function siapkanGudang() {
  if (!janji) {
    janji = indexedDBTersedia().then((bisa) => {
      if (bisa) {
        penyimpanan = penyimpananIndexedDB()
        persisten = true
      }
      return persisten
    })
  }
  return janji
}
