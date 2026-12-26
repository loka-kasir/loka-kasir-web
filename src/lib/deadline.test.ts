import { afterEach, describe, expect, it } from 'vitest'
import { applyBusinessTimeZone, formatDeadline, formatDeadlineShort } from './deadline'
import { applyMoneyLocale } from './money'

const end = '2027-01-01T16:59:59Z'

afterEach(() => {
  applyBusinessTimeZone('Asia/Jakarta')
  applyMoneyLocale('id')
})

describe('formatDeadline', () => {
  it('names the day, date, hour, and the store time zone', () => {
    expect(formatDeadline(end)).toBe('Jumat, 1 Januari 2027 pukul 23.59 WIB')
    expect(formatDeadlineShort(end)).toBe('1 Jan 2027, 23.59 WIB')
    applyBusinessTimeZone('Asia/Makassar')
    expect(formatDeadline(end)).toBe('Sabtu, 2 Januari 2027 pukul 00.59 WITA')
  })

  it('keeps the previous zone when the new one is unknown or empty', () => {
    applyBusinessTimeZone('Bukan/Zona')
    applyBusinessTimeZone(null)
    expect(formatDeadlineShort(end)).toBe('1 Jan 2027, 23.59 WIB')
  })

  it('follows the dashboard language', () => {
    applyMoneyLocale('en')
    expect(formatDeadline(end)).toBe('Friday, 1 January 2027 at 23:59 WIB')
    expect(formatDeadlineShort(end)).toBe('1 Jan 2027, 23:59 WIB')
  })
})
