import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { PROMO_POPUP_QUIET_MS, PromoBanners, PromoPopup } from './MenuPromo'

let host: HTMLDivElement, root: Root

beforeEach(() => {
  localStorage.clear()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

it('banner menampilkan semua gambar, titik hanya bila lebih dari satu', () => {
  act(() => root.render(<PromoBanners urls={['https://a/1.png', 'https://a/2.png']} />))
  expect(host.querySelectorAll('img')).toHaveLength(2)
  expect(host.querySelectorAll('span.rounded-full')).toHaveLength(2)

  act(() => root.render(<PromoBanners urls={['https://a/1.png']} />))
  expect(host.querySelectorAll('img')).toHaveLength(1)
  expect(host.querySelectorAll('span.rounded-full')).toHaveLength(0)
})

it('popup muncul setelah gambarnya termuat dan tidak muncul lagi setelah ditutup', () => {
  act(() => root.render(<PromoPopup url="https://a/p.png" scope="outlet-1" />))
  const dialog = host.querySelector('[role="dialog"]')!
  // Belum termuat: tidak boleh menghalangi menu.
  expect(dialog.className).toContain('pointer-events-none')
  act(() => { host.querySelector('img')!.dispatchEvent(new Event('load')) })
  expect(dialog.className).not.toContain('pointer-events-none')

  act(() => { host.querySelector('button')!.click() })
  expect(host.querySelector('[role="dialog"]')).toBeNull()

  // Membuka menu lagi di sesi yang sama: popup yang sama tidak muncul.
  act(() => root.render(<></>))
  act(() => root.render(<PromoPopup url="https://a/p.png" scope="outlet-1" />))
  expect(host.querySelector('[role="dialog"]')).toBeNull()
  // Gambar promo baru dari pemilik tetap muncul.
  act(() => root.render(<PromoPopup url="https://a/baru.png" scope="outlet-1" />))
  expect(host.querySelector('[role="dialog"]')).not.toBeNull()
})

it('gambar popup yang gagal dimuat menutup popup', () => {
  act(() => root.render(<PromoPopup url="https://a/rusak.png" scope="outlet-1" />))
  act(() => { host.querySelector('img')!.dispatchEvent(new Event('error')) })
  expect(host.querySelector('[role="dialog"]')).toBeNull()
})

it('popup yang ditutup muncul lagi setelah 12 jam', () => {
  localStorage.setItem('loka:menu-promo-popup:outlet-1:https://a/p.png', String(Date.now() - PROMO_POPUP_QUIET_MS - 1000))
  act(() => root.render(<PromoPopup url="https://a/p.png" scope="outlet-1" />))
  expect(host.querySelector('[role="dialog"]')).not.toBeNull()
})
