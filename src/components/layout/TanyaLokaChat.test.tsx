import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TanyaLokaChat from './TanyaLokaChat'
import { askTanyaLoka, getTanyaLokaQuota, TanyaLokaError } from '@/api/tanyaLoka'
import { setActiveLocale } from '@/lib/i18n'

vi.mock('@/api/tanyaLoka', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/tanyaLoka')>()
  return { ...actual, askTanyaLoka: vi.fn(), getTanyaLokaQuota: vi.fn() }
})

const ask = vi.mocked(askTanyaLoka)
const quota = vi.mocked(getTanyaLokaQuota)
const resets = '2027-01-01T00:00:00+07:00'

describe('TanyaLokaChat', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    setActiveLocale('id')
    quota.mockResolvedValue({ limit: 50, remaining: 40, resets_at: resets })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    ask.mockReset()
  })

  async function send(question: string) {
    const input = container.querySelector('input')!
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      setter.call(input, question)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
  }

  it('mode mitra: sapaan dan saran untuk mitra, jatah dan pertanyaan lewat jalur mitra', async () => {
    ask.mockImplementationOnce(async (_messages, onText) => {
      onText('Komisi 50% dari nilai bersih.')
      return ''
    })
    await act(async () => root.render(<TanyaLokaChat open audience="mitra" />))
    expect(quota).toHaveBeenLastCalledWith('mitra')
    expect(container.textContent).toContain('asisten AI untuk mitra')
    expect(container.textContent).not.toContain('angka toko')
    const suggestion = [...container.querySelectorAll('button')].find(b => b.textContent?.includes('komisi saya'))!
    await act(async () => suggestion.click())
    expect(ask.mock.calls[0][0]).toEqual([{ role: 'user', content: 'Bagaimana cara komisi saya dihitung?' }])
    expect(ask.mock.calls[0][4]).toBe('mitra')
    expect(container.textContent).toContain('Komisi 50% dari nilai bersih.')
  })

  it('mengalirkan jawaban AI dan mengirim percakapan sebelumnya', async () => {
    ask.mockImplementationOnce(async (_messages, onText, _signal, onRemaining) => {
      onRemaining?.(39)
      onText('Buka **Lainnya**')
      onText('Buka **Lainnya** › Produk.')
      return ''
    })
    ask.mockImplementationOnce(async (_messages, onText) => {
      onText('Sama-sama.')
      return ''
    })
    await act(async () => root.render(<TanyaLokaChat open />))
    expect(container.textContent).toContain('Sisa 40 dari 50 pertanyaan AI bulan ini')
    await send('cara tambah produk')
    expect(container.textContent).toContain('Sisa 39 dari 50')
    expect(container.querySelector('strong')?.textContent).toBe('Lainnya')
    expect(container.textContent).toContain('› Produk.')

    await send('makasih')
    expect(ask.mock.calls[1][0]).toEqual([
      { role: 'user', content: 'cara tambah produk' },
      { role: 'assistant', content: 'Buka **Lainnya** › Produk.' },
      { role: 'user', content: 'makasih' },
    ])
  })

  it('jatah bulanan habis: tautan Buku Panduan, FAQ, dan WhatsApp', async () => {
    ask.mockRejectedValueOnce(new TanyaLokaError(429, { limit: 50, remaining: 0, resets_at: resets }))
    await act(async () => root.render(<TanyaLokaChat open />))
    await send('printer error')
    expect(container.textContent).toContain('Jatah 50 pertanyaan AI bulan ini sudah habis dan terisi lagi 1 Januari')
    expect(container.textContent).toContain('Sisa 0 dari 50')
    const links = [...container.querySelectorAll('a')].map(a => a.getAttribute('href'))
    expect(links).toContain('https://www.lokakasir.id/faq')
    expect(links.find(href => href?.startsWith('https://wa.me/'))).toContain(encodeURIComponent('"printer error"'))
  })

  it('batas per jam dan galat lain dijelaskan, dengan tautan Buku Panduan', async () => {
    ask.mockRejectedValueOnce(new TanyaLokaError(429))
    ask.mockRejectedValueOnce(new TanyaLokaError(503))
    act(() => root.render(<TanyaLokaChat open />))
    await send('omzet hari ini')
    expect(container.textContent).toContain('Batas 30 pertanyaan per jam')
    await send('omzet kemarin')
    expect(container.textContent).toContain('Chat belum bisa dimuat')
    expect(container.querySelectorAll('a[href="https://www.lokakasir.id/panduan"]')).toHaveLength(2)
    // Jawaban yang gagal tidak ikut dikirim sebagai konteks.
    expect(ask.mock.calls[1][0]).toEqual([
      { role: 'user', content: 'omzet hari ini' },
      { role: 'user', content: 'omzet kemarin' },
    ])
  })
})
