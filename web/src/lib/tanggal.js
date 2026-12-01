// Tanggal dan jam dalam zona Asia/Jakarta (UTC+7, tanpa waktu musim panas).
const JAKARTA_MS = 7 * 3600 * 1000

export function hariIni(sekarangMs = Date.now()) {
  return new Date(sekarangMs + JAKARTA_MS).toISOString().slice(0, 10)
}

export function tanggalValid(t) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false
  const d = new Date(t + 'T00:00:00Z')
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t
}

export function geserHari(tanggal, n) {
  const d = new Date(tanggal + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function labelTanggal(tanggal) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(tanggal + 'T00:00:00Z'))
}

// Waktu dari server sudah berzona Jakarta: dipotong, tidak dikonversi. 2026-11-29T17:45:10+07:00 -> 17.45
export function jamDari(iso) {
  const m = /T(\d{2}):(\d{2})/.exec(String(iso))
  return m ? `${m[1]}.${m[2]}` : ''
}

export function tanggalJamDari(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso))
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}.${m[5]}` : ''
}

// "Sel 24 Nov" untuk label grafik. Murni kalender (UTC), tanpa pergeseran zona.
export function labelPendek(tanggal) {
  const bagian = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .formatToParts(new Date(tanggal + 'T00:00:00Z'))
  const ambil = (t) => bagian.find((b) => b.type === t)?.value ?? ''
  return `${ambil('weekday').replace('.', '')} ${ambil('day')} ${ambil('month').replace('.', '')}`
}
