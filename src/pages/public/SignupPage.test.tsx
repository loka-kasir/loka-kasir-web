import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import SignupPage from './SignupPage'
import { getSignupInfo, submitSignup, getSignupRenewal, claimSignupRenewal, type SignupInfo } from '@/api/public'
import { setActiveLocale, t } from '@/lib/i18n'

vi.mock('@/api/public', () => ({
  getSignupInfo: vi.fn(), submitSignup: vi.fn(), getSignupRenewal: vi.fn(), claimSignupRenewal: vi.fn(),
}))
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,QR') } }))

const info: SignupInfo = {
  business_name: 'kolam renang tirta', vertical_code: 'RENANG', logo_url: null, address: 'Jl. Air 1', phone: '0812111',
  plans: [{ id: 'p8', name: 'private 8x / 2 bulan', price: 800000, membership_days: 60, membership_visits: 8, description: '' }],
  prices: [{ name: 'tiket masuk anak', price: 15000, category: 'tiket' }],
}

let host: HTMLDivElement, root: Root
const tick = () => new Promise((r) => setTimeout(r, 50))
const type = (el: HTMLInputElement | HTMLSelectElement, value: string) => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
}

async function remount() {
  act(() => root.unmount())
  root = createRoot(host)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/daftar/tok']}>
          <Routes><Route path="/daftar/:token" element={<SignupPage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  })
  await act(async () => { await tick() })
}

beforeEach(async () => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setActiveLocale('id')
  vi.clearAllMocks()
  vi.mocked(getSignupInfo).mockResolvedValue({ data: { data: info } } as Awaited<ReturnType<typeof getSignupInfo>>)
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/daftar/tok']}>
          <Routes><Route path="/daftar/:token" element={<SignupPage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  })
  await act(async () => { await tick() })
})

afterEach(() => { act(() => root.unmount()); host.remove() })

it('menampilkan paket dan harga tiket tanpa harus mendaftar', () => {
  expect(host.textContent).toContain('Private 8x / 2 Bulan')
  expect(host.textContent).toContain(t('signupDays', { days: 60 }))
  expect(host.textContent).toContain(t('signupVisits', { visits: 8 }))
  expect(host.textContent).toContain('Tiket Masuk Anak')
})

it('mendaftar dengan paket lalu menampilkan QRIS dan tombol sudah bayar', async () => {
  vi.mocked(submitSignup).mockResolvedValue({ data: { data: {
    member_url: 'https://member.lokakasir.id/m/mt', member_token: 'mt',
    renewal: { order_id: 'o1', plan_name: 'private 8x / 2 bulan', status: 'pending', amount: 800000, mode: 'manual',
      qris_payload: '000201', expires_at: '2026-12-01T00:00:00Z' },
  } } } as Awaited<ReturnType<typeof submitSignup>>)
  vi.mocked(getSignupRenewal).mockResolvedValue({ data: { data: { order_id: 'o1', plan_name: 'x', status: 'pending', amount: 800000, expires_at: '' } } } as Awaited<ReturnType<typeof getSignupRenewal>>)
  vi.mocked(claimSignupRenewal).mockResolvedValue({ data: { data: { order_id: 'o1', plan_name: 'x', status: 'claimed', amount: 800000, expires_at: '' } } } as Awaited<ReturnType<typeof claimSignupRenewal>>)
  await act(async () => {
    type(host.querySelector('#su-name') as HTMLInputElement, 'Raka')
    type(host.querySelector('#su-phone') as HTMLInputElement, '0812345678')
    type(host.querySelector('#su-plan') as HTMLSelectElement, 'p8')
    await tick()
  })
  await act(async () => {
    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await tick()
  })
  expect(vi.mocked(submitSignup)).toHaveBeenCalledWith('tok', expect.objectContaining({ name: 'Raka', phone: '0812345678', product_id: 'p8' }))
  expect(host.textContent).toContain(t('signupDone'))
  expect(host.querySelector('img[alt="QRIS"]')).not.toBeNull()
  const claim = [...host.querySelectorAll('button')].find((b) => b.textContent === t('signupClaim'))!
  await act(async () => { claim.click(); await tick() })
  expect(vi.mocked(claimSignupRenewal)).toHaveBeenCalledWith('mt', 'o1')
})

it('tanpa paket: cukup terdaftar, bayar di kasir', async () => {
  vi.mocked(submitSignup).mockResolvedValue({ data: { data: { member_url: 'https://m/x', member_token: 'x' } } } as Awaited<ReturnType<typeof submitSignup>>)
  await act(async () => {
    type(host.querySelector('#su-name') as HTMLInputElement, 'Nadia')
    type(host.querySelector('#su-phone') as HTMLInputElement, '0812345679')
    await tick()
  })
  await act(async () => {
    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await tick()
  })
  expect(host.textContent).toContain(t('signupDoneNoPay'))
  expect(vi.mocked(submitSignup).mock.calls[0][1].product_id).toBeUndefined()
})

it('paket tampil sebagai katalog bergambar; mengetuk kartu memilih paket', async () => {
  vi.mocked(getSignupInfo).mockResolvedValue({ data: { data: {
    ...info, plans: [{ ...info.plans[0], image_url: 'https://img/p8.jpg' }],
  } } } as Awaited<ReturnType<typeof getSignupInfo>>)
  await remount()
  const card = host.querySelector('[data-plan-card="p8"]') as HTMLButtonElement
  expect(card.querySelector('img')!.getAttribute('src')).toBe('https://img/p8.jpg')
  await act(async () => { card.click(); await tick() })
  expect(card.getAttribute('aria-pressed')).toBe('true')
  expect((host.querySelector('#su-plan') as HTMLSelectElement).value).toBe('p8')
})

it('dengan WhatsApp admin: sudah bayar membuka chat admin berisi bukti, transfer ditawarkan', async () => {
  vi.mocked(getSignupInfo).mockResolvedValue({ data: { data: { ...info, contact_whatsapp: '6281299998888' } } } as Awaited<ReturnType<typeof getSignupInfo>>)
  await remount()
  vi.mocked(submitSignup).mockResolvedValue({ data: { data: {
    member_url: 'https://m/mt', member_token: 'mt',
    renewal: { order_id: 'o1', plan_name: 'private 8x / 2 bulan', status: 'pending', amount: 800123, mode: 'manual',
      qris_payload: '000201', expires_at: '2026-12-01T00:00:00Z' },
  } } } as Awaited<ReturnType<typeof submitSignup>>)
  vi.mocked(getSignupRenewal).mockResolvedValue({ data: { data: { order_id: 'o1', plan_name: 'x', status: 'pending', amount: 800123, expires_at: '' } } } as Awaited<ReturnType<typeof getSignupRenewal>>)
  vi.mocked(claimSignupRenewal).mockResolvedValue({ data: { data: { order_id: 'o1', plan_name: 'x', status: 'claimed', amount: 800123, expires_at: '' } } } as Awaited<ReturnType<typeof claimSignupRenewal>>)
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  await act(async () => {
    type(host.querySelector('#su-name') as HTMLInputElement, 'Raka')
    type(host.querySelector('#su-phone') as HTMLInputElement, '0812345678')
    type(host.querySelector('#su-plan') as HTMLSelectElement, 'p8')
    await tick()
  })
  await act(async () => {
    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await tick()
  })
  const transfer = [...host.querySelectorAll('a')].find((a) => a.textContent === t('signupTransferAsk'))!
  expect(transfer.href).toContain('https://wa.me/6281299998888?text=')
  expect(decodeURIComponent(transfer.href)).toContain('transfer')
  const claim = [...host.querySelectorAll('button')].find((b) => b.textContent === t('signupClaimWa'))!
  await act(async () => { claim.click(); await tick() })
  expect(vi.mocked(claimSignupRenewal)).toHaveBeenCalledWith('mt', 'o1')
  const url = decodeURIComponent(open.mock.calls[0][0] as string)
  expect(url).toContain('https://wa.me/6281299998888')
  expect(url).toContain('Raka')
  expect(url).toContain('Private 8x / 2 Bulan')
  open.mockRestore()
})
