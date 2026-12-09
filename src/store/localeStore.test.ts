import { describe, it, expect, afterEach, vi } from 'vitest'
import { initialLocale } from './localeStore'

/**
 * Menyetel bahasa peramban dan zona waktu perangkat untuk satu pemeriksaan.
 *
 * `navigator.languages` hanya bisa dibaca, jadi diganti lewat defineProperty;
 * zona waktunya disuntik dengan menambal `Intl.DateTimeFormat`.
 */
function pretendDevice(languages: string[], timeZone: string) {
  Object.defineProperty(navigator, 'languages', { value: languages, configurable: true })
  Object.defineProperty(navigator, 'language', { value: languages[0] ?? '', configurable: true })
  vi.spyOn(Intl, 'DateTimeFormat').mockReturnValue({
    resolvedOptions: () => ({ timeZone }),
  } as unknown as Intl.DateTimeFormat)
}

afterEach(() => vi.restoreAllMocks())

describe('initialLocale', () => {
  it('selalu Bahasa Indonesia untuk pengunjung baru, apa pun bahasa perangkatnya', () => {
    // HP Android berbahasa Inggris di Jakarta dulu disambut bahasa Inggris.
    for (const [langs, zone] of [[['en-US'], 'Asia/Jakarta'], [['de-DE'], 'Europe/Berlin'], [['id-ID'], 'Asia/Jakarta'], [[], 'UTC']] as const) {
      pretendDevice([...langs], zone)
      expect(initialLocale()).toBe('id')
    }
  })
})
