import { activeMoney } from './money'

const ZONE_LABELS: Record<string, string> = {
  'Asia/Jakarta': 'WIB',
  'Asia/Pontianak': 'WIB',
  'Asia/Makassar': 'WITA',
  'Asia/Jayapura': 'WIT',
}

let timeZone = 'Asia/Jakarta'

/** Zona waktu toko, bukan zona peramban: batas bayar berlaku menurut toko. */
export function applyBusinessTimeZone(zone?: string | null) {
  if (!zone) return
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    timeZone = zone
  } catch {
    // Zona tak dikenal peramban ini: tetap pakai yang sebelumnya.
  }
}

function zoneLabel(at: Date): string {
  return ZONE_LABELS[timeZone]
    ?? new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'short' })
      .formatToParts(at).find((part) => part.type === 'timeZoneName')?.value
    ?? timeZone
}

function parts(at: Date, locale: string, options: Intl.DateTimeFormatOptions) {
  const found = Object.fromEntries(
    new Intl.DateTimeFormat(locale, { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...options })
      .formatToParts(at).map((part) => [part.type, part.value]),
  )
  return found as Record<'weekday' | 'day' | 'month' | 'year' | 'hour' | 'minute', string>
}

/** "Jumat, 1 Januari 2027 pukul 23.59 WIB" / "Friday, 1 January 2027 at 23:59 WIB". */
export function formatDeadline(date: string | Date): string {
  const at = new Date(date)
  const english = activeMoney().intlLocale.startsWith('en')
  const p = parts(at, english ? 'en-GB' : 'id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const day = `${p.weekday}, ${p.day} ${p.month} ${p.year}`
  return english
    ? `${day} at ${p.hour}:${p.minute} ${zoneLabel(at)}`
    : `${day} pukul ${p.hour}.${p.minute} ${zoneLabel(at)}`
}

/** "1 Jan 2027, 23.59 WIB" untuk daftar yang sempit. */
export function formatDeadlineShort(date: string | Date): string {
  const at = new Date(date)
  const english = activeMoney().intlLocale.startsWith('en')
  const p = parts(at, english ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
  return `${p.day} ${p.month} ${p.year}, ${p.hour}${english ? ':' : '.'}${p.minute} ${zoneLabel(at)}`
}
