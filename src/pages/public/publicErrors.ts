import { isAxiosError } from 'axios'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

/**
 * Kode alasan dari server → kalimat dalam bahasa pengunjung.
 *
 * Kalimat galat server selalu berbahasa Indonesia; halaman publik mengikuti
 * bahasa peramban. Tanpa peta ini, pengunjung berbahasa Inggris membaca satu
 * kalimat Indonesia di tengah halaman Inggris. Kodenya kembaran konstanta
 * `Code…` di loka-kasir-service/service/public_error.go.
 */
const CODE_TEXT: Record<string, MessageKey> = {
  QR_PRO_REQUIRED: 'errQrProRequired',
  BOOKING_CANCELED: 'errBookingCanceled',
  BOOKING_COMPLETED: 'errBookingCompleted',
  BOOKING_ONGOING: 'errBookingOngoing',
  BOOKING_STARTED: 'errBookingStarted',
  BOOKING_PAID: 'errBookingPaid',
  RESCHEDULE_CLOSED: 'errRescheduleClosed',
  RESCHEDULE_USED: 'errRescheduleUsed',
  RESCHEDULE_TOO_LATE: 'errRescheduleTooLate',
  RESCHEDULE_CHANGED: 'errRescheduleChanged',
  COURT_NOT_FOUND: 'errCourtNotFound',
  ONLINE_ORDER_CLOSED: 'errOnlineOrderClosed',
  ONLINE_BOOKING_CLOSED: 'errOnlineBookingClosed',
  TIME_PASSED: 'errTimePassed',
  DURATION_LOCKED: 'errDurationLocked',
  OUTSIDE_HOURS: 'errOutsideHours',
  PRICE_BELOW_DEPOSIT: 'errPriceBelowDeposit',
  SLOT_TAKEN: 'errSlotTaken',
  INVALID_PHONE: 'errInvalidPhone',
  CANCEL_CLOSED: 'errCancelClosed',
  CANCEL_HAS_PAYMENT: 'errCancelHasPayment',
  CANCEL_TOO_LATE: 'errCancelTooLate',
  CANCEL_CHANGED: 'errCancelChanged',
  BALANCE_MISMATCH: 'errBalanceMismatch',
  BALANCE_LOCKED: 'errBalanceLocked',
  UNIT_BOOKING_CLOSED: 'errUnitBookingClosed',
  UNIT_BOOKING_NOT_FOUND: 'errUnitBookingNotFound',
  UNIT_NOT_BOOKABLE: 'errUnitNotBookable',
  UNIT_BAD_DURATION: 'errUnitBadDuration',
  UNIT_OUT_OF_RANGE: 'errUnitOutOfRange',
  UNIT_TOO_MANY: 'errUnitTooMany',
  UNIT_PAY_OFF: 'errUnitPayOff',
  UNIT_NOT_PAYABLE: 'errUnitNotPayable',
  UNIT_CANCEL_LATE: 'errUnitCancelLate',
}

type Params = Record<string, string | number>

/** Kalimat untuk sebuah kode alasan, atau null bila kodenya belum dikenal. */
export function codeText(code: string | null | undefined, params?: Params | null): string | null {
  const key = code ? CODE_TEXT[code] : undefined
  return key ? t(key, params ?? undefined) : null
}

/**
 * Pesan untuk galat permintaan publik: kode yang dikenal diterjemahkan;
 * pembatasan laju tanpa kode menjadi "terlalu banyak percobaan"; selain itu
 * pesan server apa adanya, lalu [fallback].
 */
export function publicErrorText(error: unknown, fallback: MessageKey): string {
  if (!isAxiosError(error)) return t(fallback)
  const body = error.response?.data as
    | { message?: string; error?: { code?: string }; data?: Params }
    | undefined
  const known = codeText(body?.error?.code, body?.data)
  if (known) return known
  if (error.response?.status === 429) return t('pbTooMany')
  return body?.message || t(fallback)
}
