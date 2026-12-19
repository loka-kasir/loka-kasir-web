import type { PublicUnitBooking, PublicUnitBookingInfo, PublicUnitBookingProduct, PublicUnitBookingUnit } from '@/api/public'
import type { MessageKey } from '@/lib/messages'
import { activeLocale, t } from '@/lib/i18n'
import { formatCurrency } from '@/lib/utils'
import { addDays, durationText, wallToIso, zoneOffset, type SlotOption, type SlotState } from './publicBookingTime'

/** "Rp12.000/jam", "Rp30.000 / 3 jam", "Rp50.000 · sampai 5 jam". */
export function rateLabel(p: PublicUnitBookingProduct): string {
  const price = formatCurrency(p.price)
  if (p.mode === 'METER') return t('unbRateMeter', { price })
  if (p.mode === 'FLAT') return t('unbRateFlat', { price, duration: durationText(p.package_minutes) })
  return t('unbRatePackage', { price, duration: durationText(p.package_minutes) })
}

/** Perkiraan sewa [minutes] menit — sama dengan rentalBookingPrice di server. */
export function estimate(p: PublicUnitBookingProduct, minutes: number): number {
  if (p.mode === 'METER') return p.price * Math.floor(minutes / 60)
  if (p.mode === 'FLAT') return p.price
  return p.package_minutes > 0 ? p.price * Math.floor(minutes / p.package_minutes) : 0
}

/**
 * Semua jam mulai [unit] pada tanggal info untuk durasi [duration] menit:
 * tiap [info.slot_minutes] dari 00.00 sampai 23.30. Lewat = sebelum jam mulai
 * paling cepat dari server; terisi = beririsan dengan booking lain atau
 * dengan sesi yang sedang berjalan.
 */
export function unitSlots(info: Pick<PublicUnitBookingInfo, 'date' | 'timezone' | 'earliest_start' | 'slot_minutes'>,
  unit: Pick<PublicUnitBookingUnit, 'busy'>, duration: number): SlotOption[] {
  const offset = zoneOffset(info.timezone, new Date(`${info.date}T12:00:00Z`))
  const earliest = Date.parse(info.earliest_start)
  const busy = unit.busy.map((b) => [Date.parse(b.start_at), Date.parse(b.end_at)] as const)
  const step = info.slot_minutes > 0 ? info.slot_minutes : 30
  const out: SlotOption[] = []
  for (let m = 0; m < 1440; m += step) {
    const s = Date.parse(wallToIso(info.date, m, offset))
    const e = s + duration * 60_000
    const state: SlotState = s < earliest ? 'past' : busy.some(([bs, be]) => s < be && bs < e) ? 'taken' : 'free'
    out.push({ minute: m, state })
  }
  return out
}

/** Pilihan tanggal: hari ini sampai [last], berlabel "Hari ini", "Besok", "Sen 22". */
export function dayChips(today: string, last: string): { date: string; top: string; bottom: string }[] {
  const out: { date: string; top: string; bottom: string }[] = []
  const locale = activeLocale() === 'en' ? 'en-GB' : 'id-ID'
  for (let d = today, i = 0; d <= last && i < 14; d = addDays(d, 1), i++) {
    const date = new Date(`${d}T12:00:00Z`)
    const weekday = date.toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' })
    const day = date.toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })
    out.push({ date: d, top: i === 0 ? t('unbToday') : i === 1 ? t('unbTomorrow') : weekday, bottom: day })
  }
  return out
}

export type BookingTone = 'success' | 'warning' | 'info' | 'neutral'

/** Keadaan booking dari sudut pemesan: judul, keterangan, warna. */
export function bookingState(b: PublicUnitBooking): { title: MessageKey; body: MessageKey; tone: BookingTone } {
  switch (b.status) {
    case 'STARTED': return { title: 'unbStatusStarted', body: 'unbStatusStartedBody', tone: 'success' }
    case 'CANCELED': return { title: 'unbStatusCanceled', body: 'unbStatusCanceledBody', tone: 'neutral' }
    case 'NO_SHOW': return { title: 'unbStatusNoShow', body: 'unbStatusNoShowBody', tone: 'neutral' }
  }
  if (b.paid_amount > 0) return { title: 'unbStatusPaid', body: 'unbStatusPaidBody', tone: 'success' }
  if (b.payment_claimed) return { title: 'unbStatusClaimed', body: 'unbStatusClaimedBody', tone: 'warning' }
  if (b.pay_order_id) return { title: 'unbStatusWaitingPay', body: 'unbStatusWaitingPayBody', tone: 'warning' }
  return { title: 'unbStatusBooked', body: 'unbStatusBookedBody', tone: 'info' }
}
