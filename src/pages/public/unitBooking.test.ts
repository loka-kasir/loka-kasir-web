import { beforeEach, expect, it } from 'vitest'
import type { PublicUnitBooking } from '@/api/public'
import { setActiveLocale } from '@/lib/i18n'
import { bookingState, dayChips, estimate, unitSlots } from './unitBooking'

beforeEach(() => setActiveLocale('id'))

it('prices bookings the way the server does', () => {
  expect(estimate({ name: 'PS5', mode: 'METER', price: 12000, package_minutes: 0, durations: [] }, 120)).toBe(24000)
  expect(estimate({ name: 'PS5', mode: 'PAKET', price: 30000, package_minutes: 180, durations: [] }, 360)).toBe(60000)
  expect(estimate({ name: 'PS5', mode: 'FLAT', price: 50000, package_minutes: 300, durations: [] }, 300)).toBe(50000)
})

it('marks start times before the lead time as past and overlaps as taken', () => {
  const info = { date: '2026-12-20', timezone: 'Asia/Jakarta', earliest_start: '2026-12-20T03:00:00Z', slot_minutes: 30 }
  // Terisi 12.00–14.00 WIB (05:00–07:00Z).
  const unit = { busy: [{ start_at: '2026-12-20T05:00:00Z', end_at: '2026-12-20T07:00:00Z', kind: 'booked' as const }] }
  const slots = unitSlots(info, unit, 60)
  const at = (h: number, m = 0) => slots.find((s) => s.minute === h * 60 + m)!.state
  expect(slots).toHaveLength(48)
  expect(at(9, 30)).toBe('past')
  expect(at(10)).toBe('free')
  expect(at(11)).toBe('free') // 11–12 tepat bersebelahan
  expect(at(11, 30)).toBe('taken')
  expect(at(13, 30)).toBe('taken')
  expect(at(14)).toBe('free')
})

it('labels the first two days as today and tomorrow', () => {
  const chips = dayChips('2026-12-19', '2026-12-26')
  expect(chips).toHaveLength(8)
  expect(chips[0].top).toBe('Hari ini')
  expect(chips[1].top).toBe('Besok')
})

it('tells the booker what state the booking is in', () => {
  const base = { status: 'BOOKED', paid_amount: 0, payment_claimed: false, pay_order_id: null } as unknown as PublicUnitBooking
  expect(bookingState(base).title).toBe('unbStatusBooked')
  expect(bookingState({ ...base, pay_order_id: 'o1' }).title).toBe('unbStatusWaitingPay')
  expect(bookingState({ ...base, pay_order_id: 'o1', payment_claimed: true }).title).toBe('unbStatusClaimed')
  expect(bookingState({ ...base, paid_amount: 24000 }).title).toBe('unbStatusPaid')
  expect(bookingState({ ...base, status: 'STARTED' }).title).toBe('unbStatusStarted')
  expect(bookingState({ ...base, status: 'CANCELED' }).title).toBe('unbStatusCanceled')
})
