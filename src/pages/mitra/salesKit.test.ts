import { describe, expect, it } from 'vitest'
import { captionPlatforms, captions, fillSalesTemplate, objections, sellingPoints, tutorialSteps } from './salesKit'
import { tutorialGroups } from './salesVideos'

const vars = { code: 'ODHI20', link: 'https://app.lokakasir.id/register?ref=ODHI20' }

describe('bahan jualan mitra', () => {
  it('setiap caption terisi kode & link tanpa sisa placeholder dan muat batas platform', () => {
    for (const p of captionPlatforms) {
      expect(captions[p.key].length).toBeGreaterThanOrEqual(2)
      for (const c of captions[p.key]) {
        const text = fillSalesTemplate(c.text, vars)
        expect(text).not.toMatch(/\{(kode|link|app)\}/)
        expect(text).toContain('ODHI20')
        if (p.limit) expect(text.length).toBeLessThanOrEqual(p.limit)
      }
    }
  })

  it('caption tetap muat untuk kode sales baru sepanjang 12 karakter', () => {
    const longest = { code: 'SALEABCDEFGH', link: 'https://app.lokakasir.id/register?ref=SALEABCDEFGH' }
    for (const platform of captionPlatforms) for (const caption of captions[platform.key]) {
      const text = fillSalesTemplate(caption.text, longest)
      if (platform.limit) expect(text.length, caption.title).toBeLessThanOrEqual(platform.limit)
    }
  })

  it('poin jualan & jawaban tidak menyisakan placeholder', () => {
    for (const t of [...sellingPoints, ...objections.map((o) => o.a), ...tutorialSteps.map((s) => s.body)]) {
      expect(fillSalesTemplate(t, vars)).not.toMatch(/\{(kode|link|app)\}/)
    }
  })

  it('setiap langkah tutorial menunjuk video yang ada', () => {
    const keys = new Set(tutorialGroups.flatMap((g) => g.videos.map((v) => v.key)))
    for (const step of tutorialSteps) for (const k of step.videos) expect(keys.has(k)).toBe(true)
    for (const g of tutorialGroups) for (const v of g.videos) expect(v.phone ?? v.tablet).toMatch(/^[\w-]{11}$/)
  })
})

describe('akun demo mitra', () => {
  it('teks WhatsApp memuat login pemilik, semua bisnis, karyawan, dan PIN', async () => {
    const { allDemoAccountsText, demoAccounts, demoAccountText, DEMO_EMAIL } = await import('./demoAccounts')
    const all = allDemoAccountsText()
    expect(all).toContain('*admin123*')
    expect(all).toContain('*3214*')
    expect(all).toContain(DEMO_EMAIL)
    for (const a of demoAccounts) {
      expect(all).toContain(a.name)
      for (const s of a.staff) expect(all).toContain(`${s.username} · PIN ${s.pin}`)
      expect(demoAccountText(a)).toContain('admin123')
    }
    expect(new Set(demoAccounts.map((a) => a.name)).size).toBe(demoAccounts.length)
  })

  it('PIN tidak kembar dalam satu bisnis (login PIN mengambil yang pertama cocok)', async () => {
    const { demoAccounts, DEMO_PIN } = await import('./demoAccounts')
    for (const a of demoAccounts) {
      const pins = [DEMO_PIN, ...a.staff.map((s) => s.pin)]
      expect(new Set(pins).size, a.name).toBe(pins.length)
    }
  })
})
