import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import SignupPage from './SignupPage'
import { getSignupInfo, submitSignup, getSignupRenewal, claimSignupRenewal, claimSignupTransfer, type SignupInfo } from '@/api/public'
import { setActiveLocale, t } from '@/lib/i18n'

vi.mock('@/api/public', () => ({
  getSignupInfo: vi.fn(), submitSignup: vi.fn(), getSignupRenewal: vi.fn(), claimSignupRenewal: vi.fn(), claimSignupTransfer: vi.fn(),
}))
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,QR') } }))

const info: SignupInfo = {
  business_name: 'kolam renang tirta', vertical_code: 'RENANG', logo_url: null, address: 'Jl. Air 1', phone: '0812111',
  plans: [{ id: 'p8', name: 'private 8x / 2 bulan', price: 800000, membership_days: 60, membership_visits: 8, description: '' }],
  prices: [{ name: 'tiket masuk anak', price: 15000, category: 'tiket' }],
  qris_available: true,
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
  window.scrollTo = vi.fn() as typeof window.scrollTo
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

type Res<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>
const withInfo = async (patch: Partial<SignupInfo>) => {
  vi.mocked(getSignupInfo).mockResolvedValue({ data: { data: { ...info, ...patch } } } as Res<typeof getSignupInfo>)
  await remount()
}
const fill = async (fields: Record<string, string>) => {
  await act(async () => {
    for (const [id, v] of Object.entries(fields)) type(host.querySelector(`#${id}`) as HTMLInputElement, v)
    await tick()
  })
}
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy()
  await act(async () => { (el as HTMLElement).click(); await tick() })
}
const button = (label: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(label))
const link = (label: string) => [...host.querySelectorAll('a')].find((a) => a.textContent?.includes(label))
const pickPlan = async (id = 'p8') => {
  await click(host.querySelector(`[data-plan-card="${id}"]`))
  await click(host.querySelector('[data-plan-choose]'))
}
const steps = () => host.querySelector('[data-signup-steps]')?.getAttribute('data-signup-steps')
const submitData = async (name = 'Nadia', phone = '0812345679', extra: Record<string, string> = {}) => {
  await fill({ 'su-name': name, 'su-phone': phone, ...extra })
  await act(async () => {
    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await tick()
  })
}
const pending = (amount = 800000) => ({ order_id: 'o1', plan_name: 'private 8x / 2 bulan', status: 'pending' as const, amount,
  mode: 'manual' as const, qris_payload: '000201', expires_at: '2026-12-01T00:00:00Z' })
const coaches = [{ id: 'c1', name: 'coach firdzan', photo_url: 'https://img/coach-firdzan.jpg' }, { id: 'c2', name: 'coach dina' }]

it('langkah 1 hanya data; Lanjutkan membuka katalog paket berdeskripsi dan harga lain', async () => {
  await withInfo({ plans: [{ ...info.plans[0], description: 'Kelas privat 1 murid 1 coach' }] })
  expect(steps()).toBe('1')
  expect(host.querySelector('[data-plan-card]')).toBeNull()
  expect(button(t('signupNext'))!.disabled).toBe(true)
  await submitData()
  expect(steps()).toBe('2')
  expect(host.textContent).toContain('Private 8x / 2 Bulan')
  expect(host.textContent).toContain(t('signupDays', { days: 60 }))
  expect(host.textContent).toContain(t('signupVisits', { visits: 8 }))
  expect(host.querySelector('[data-plan-description]')).toBeNull()
  expect(host.textContent).toContain('Tiket Masuk Anak')
  expect(vi.mocked(submitSignup)).not.toHaveBeenCalled()
})

it('katalog petak: ketuk paket membuka detail berdeskripsi lengkap; Kembali tanpa memilih, Ganti kembali ke katalog', async () => {
  await withInfo({ plans: [
    { ...info.plans[0], description: 'Kelas privat\n1 murid 1 coach' },
    { id: 'g1', name: 'klub grup a', price: 300000, membership_days: 30, membership_visits: 24, description: '' },
  ], coaches })
  await submitData()
  expect(host.querySelectorAll('[data-plan-card]').length).toBe(2)
  await click(host.querySelector('[data-plan-card="p8"]'))
  const detail = host.querySelector('[data-plan-detail="p8"]')!
  expect(detail.querySelector('[data-plan-description]')!.textContent).toBe('Kelas privat\n1 murid 1 coach')
  expect(host.querySelector('[data-plan-card]')).toBeNull()
  expect(button(t('signupSkipPlan'))).toBeUndefined()
  await click(button(t('signupBack')))
  expect(steps()).toBe('2')
  expect(host.querySelectorAll('[data-plan-card]').length).toBe(2)
  expect(host.querySelector('[data-coach-section]')).toBeNull()
  await pickPlan('g1')
  expect(host.querySelector('[data-plan-chosen="g1"]')).not.toBeNull()
  expect(host.querySelector('[data-coach-section]')).not.toBeNull()
  expect(host.textContent).not.toContain('Tiket Masuk Anak')
  await click(host.querySelector('[data-plan-change]'))
  expect(host.querySelectorAll('[data-plan-card]').length).toBe(2)
  expect(host.querySelector('[data-coach-section]')).toBeNull()
})

it('tanpa paket online: langkah data langsung mendaftar, bayar di kasir', async () => {
  await withInfo({ plans: [] })
  vi.mocked(submitSignup).mockResolvedValue({ data: { data: { member_url: 'https://m/x', member_token: 'x' } } } as Res<typeof submitSignup>)
  expect(steps()).toBeUndefined()
  await submitData()
  expect(host.textContent).toContain(t('signupDoneNoPay'))
  expect(vi.mocked(submitSignup).mock.calls[0][1].product_id).toBeUndefined()
})

it('paket bergambar; coach wajib dipilih setelah paket, lalu ringkasan memuat paket, coach & total', async () => {
  await withInfo({ plans: [{ ...info.plans[0], image_url: 'https://img/p8.jpg' }], coaches })
  await submitData('Nadia', '0812345679', { 'su-parent': 'Bu Sari' })
  const card = host.querySelector('[data-plan-card="p8"]') as HTMLButtonElement
  expect(card.querySelector('img')!.getAttribute('src')).toBe('https://img/p8.jpg')
  expect(host.querySelector('[data-coach-section]')).toBeNull()
  await pickPlan()
  expect(host.querySelector('[data-plan-chosen="p8"]')).not.toBeNull()
  expect(host.querySelector('[data-plan-card]')).toBeNull()
  expect(host.querySelector('[data-coach-section]')).not.toBeNull()
  expect(button(t('signupPickCoachFirst'))!.disabled).toBe(true)
  // Foto coach tampil; coach tanpa foto memakai inisial.
  expect(host.querySelector('[data-coach="c1"] [data-coach-photo]')!.getAttribute('src')).toBe('https://img/coach-firdzan.jpg')
  expect(host.querySelector('[data-coach="c2"] [data-coach-photo]')).toBeNull()
  expect(host.querySelector('[data-coach="c2"] [data-coach-initials]')!.textContent).toBe('CD')
  await click(host.querySelector('[data-coach="c1"]'))
  await click(button(t('signupNext')))
  expect(steps()).toBe('3')
  const summary = host.querySelector('[data-summary]')!.textContent!
  for (const v of ['Nadia', 'Bu Sari', 'Private 8x / 2 Bulan', 'Coach Firdzan']) expect(summary).toContain(v)
  expect(summary).toContain(t('signupTotal'))
  await click(button(t('signupBack')))
  expect(steps()).toBe('2')
  expect((host.querySelector('[data-coach="c1"]') as HTMLButtonElement).getAttribute('aria-pressed')).toBe('true')
})

it('QRIS: daftar dengan coach, tampil QR, sudah bayar membuka WhatsApp berisi data & coach', async () => {
  await withInfo({ coaches, contact_whatsapp: '6281299998888' })
  vi.mocked(submitSignup).mockResolvedValue({ data: { data: { member_url: 'https://m/mt', member_token: 'mt', renewal: pending() } } } as Res<typeof submitSignup>)
  vi.mocked(getSignupRenewal).mockResolvedValue({ data: { data: pending() } } as Res<typeof getSignupRenewal>)
  vi.mocked(claimSignupRenewal).mockResolvedValue({ data: { data: { ...pending(), status: 'claimed' } } } as Res<typeof claimSignupRenewal>)
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  await submitData('Nadia', '0812345679', { 'su-parent': 'Bu Sari', 'su-birth': '2016-03-09' })
  await pickPlan()
  await click(host.querySelector('[data-coach="c1"]'))
  await click(button(t('signupNext')))
  expect(button(t('signupSubmitPay'))!.disabled).toBe(true)
  await click(host.querySelector('[data-pay-with="qris"]'))
  await click(button(t('signupSubmitPay')))
  expect(vi.mocked(submitSignup)).toHaveBeenCalledWith('tok', expect.objectContaining({
    name: 'Nadia', parent_name: 'Bu Sari', product_id: 'p8', coach_id: 'c1', pay_with: 'qris' }))
  expect(host.querySelector('img[alt="QRIS"]')).not.toBeNull()
  expect(steps()).toBe('3')
  vi.mocked(getSignupRenewal).mockResolvedValue({ data: { data: { ...pending(), status: 'claimed' } } } as Res<typeof getSignupRenewal>)
  await click(button(t('signupClaimWa')))
  expect(vi.mocked(claimSignupRenewal)).toHaveBeenCalledWith('mt', 'o1')
  const text = decodeURIComponent(open.mock.calls[0][0] as string)
  expect(text).toContain('https://wa.me/6281299998888')
  for (const v of ['Kolam Renang Tirta', 'Nama: Nadia', 'Orang tua/wali: Bu Sari', 'Tanggal lahir: 09/03/2016',
    'Paket: Private 8x / 2 Bulan', 'Coach: Coach Firdzan', t('signupWaProofNote')]) expect(text).toContain(v)
  expect(text).not.toContain('Catatan:')
  expect(steps()).toBe('4')
  expect(link(t('signupWaConfirm'))).toBeTruthy()
  open.mockRestore()
})

it('transfer bank: rekening tampil, sudah transfer membuat nota menunggu dicek & membuka WhatsApp', async () => {
  await withInfo({ contact_whatsapp: '6281299998888', qris_available: false,
    transfer: { bank_name: 'BCA', account_number: '1234567890', account_holder: 'Athena Swim' } })
  vi.mocked(submitSignup).mockResolvedValue({ data: { data: { member_url: 'https://m/mt', member_token: 'mt',
    transfer: { product_id: 'p8', plan_name: 'private 8x / 2 bulan', amount: 800000 } } } } as Res<typeof submitSignup>)
  const claimed = { ...pending(), status: 'claimed' as const, mode: undefined, qris_payload: null }
  vi.mocked(claimSignupTransfer).mockResolvedValue({ data: { data: claimed } } as Res<typeof claimSignupTransfer>)
  vi.mocked(getSignupRenewal).mockResolvedValue({ data: { data: claimed } } as Res<typeof getSignupRenewal>)
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  await submitData('Raka', '0812345678')
  await pickPlan()
  await click(button(t('signupNext')))
  // Hanya transfer yang tersedia → langsung terpilih.
  expect(host.querySelector('[data-pay-with="qris"]')).toBeNull()
  expect(host.querySelector('[data-pay-with="transfer"]')!.getAttribute('aria-pressed')).toBe('true')
  await click(button(t('signupSubmitPay')))
  expect(vi.mocked(submitSignup).mock.calls[0][1]).toMatchObject({ product_id: 'p8', pay_with: 'transfer' })
  const account = host.querySelector('[data-transfer-account]')!.textContent!
  for (const v of ['BCA', '1234567890', 'Athena Swim']) expect(account).toContain(v)
  expect(host.querySelector('[data-transfer-amount]')!.textContent).toContain('800.000')
  await click(button(t('signupTransferClaimWa')))
  expect(vi.mocked(claimSignupTransfer)).toHaveBeenCalledWith('mt', 'p8')
  expect(decodeURIComponent(open.mock.calls[0][0] as string)).toContain('Nama: Raka')
  expect(host.querySelector('[data-transfer-claimed]')).not.toBeNull()
  expect(steps()).toBe('4')
  open.mockRestore()
})

it('transfer tanpa rekening: tanya rekening ke Admin lewat WhatsApp', async () => {
  await withInfo({ contact_whatsapp: '6281299998888', transfer: null })
  vi.mocked(submitSignup).mockResolvedValue({ data: { data: { member_url: 'https://m/mt', member_token: 'mt',
    transfer: { product_id: 'p8', plan_name: 'private 8x / 2 bulan', amount: 800000 } } } } as Res<typeof submitSignup>)
  await submitData('Raka', '0812345678')
  await pickPlan()
  await click(button(t('signupNext')))
  await click(host.querySelector('[data-pay-with="transfer"]'))
  await click(button(t('signupSubmitPay')))
  expect(host.querySelector('[data-transfer-account]')).toBeNull()
  const ask = link(t('signupTransferAsk'))!
  expect(ask.href).toContain('https://wa.me/6281299998888?text=')
  expect(decodeURIComponent(ask.href)).toContain(t('signupWaTransferClose'))
})

it('tanpa WhatsApp & rekening: transfer tidak ditawarkan, langkah kirim bukti tetap tampil di atas', async () => {
  await withInfo({ phone: '', transfer: null })
  await submitData('Raka', '0812345678')
  await pickPlan()
  await click(button(t('signupNext')))
  expect(host.querySelector('[data-pay-with="transfer"]')).toBeNull()
  expect(host.querySelector('[data-pay-with="qris"]')!.getAttribute('aria-pressed')).toBe('true')
})

it('paket dipilih tapi server tak bisa menagih online: tanya cara bayar lewat WhatsApp', async () => {
  await withInfo({ contact_whatsapp: '6281299998888' })
  vi.mocked(submitSignup).mockResolvedValue({ data: { data: { member_url: 'https://m/x', member_token: 'x', payment_note: 'QRIS belum aktif' } } } as Res<typeof submitSignup>)
  await submitData('Raka', '0812345678')
  await pickPlan()
  await click(button(t('signupNext')))
  await click(host.querySelector('[data-pay-with="qris"]'))
  await click(button(t('signupSubmitPay')))
  const ask = link(t('signupAskPayWa'))!
  const text = decodeURIComponent(ask.href)
  expect(text).toContain('Paket: Private 8x / 2 Bulan')
  expect(text).toContain(t('signupWaAskPayClose'))
  expect(host.textContent).not.toContain(t('signupDoneNoPay'))
})

it('lewati paket: daftar saja tanpa paket', async () => {
  vi.mocked(submitSignup).mockResolvedValue({ data: { data: { member_url: 'https://m/x', member_token: 'x' } } } as Res<typeof submitSignup>)
  await submitData()
  await pickPlan()
  await click(button(t('signupSkipPlan')))
  expect(vi.mocked(submitSignup).mock.calls[0][1]).toMatchObject({ product_id: undefined, coach_id: undefined, pay_with: undefined })
  expect(host.textContent).toContain(t('signupDoneNoPay'))
})

it('selesai daftar: dua QR — absen (kode kartu) dan data siswa (halaman member) — bisa dicetak', async () => {
  vi.mocked(submitSignup).mockResolvedValue({ data: { data: { member_url: 'https://member.lokakasir.id/m/mt', member_token: 'mt',
    card_qr: 'LKM:K7P2QXMA' } } } as Res<typeof submitSignup>)
  const toDataURL = vi.mocked((await import('qrcode')).default.toDataURL)
  const print = vi.spyOn(window, 'print').mockImplementation(() => {})
  await submitData()
  await click(button(t('signupSkipPlan')))
  expect(host.querySelector('[data-signup-qr="card"] img')).not.toBeNull()
  expect(host.querySelector('[data-signup-qr="member"] img')).not.toBeNull()
  const payloads = toDataURL.mock.calls.map((c) => c[0])
  expect(payloads).toContain('LKM:K7P2QXMA')
  expect(payloads).toContain('https://member.lokakasir.id/m/mt')
  await click(button(t('signupQrPrint')))
  expect(print).toHaveBeenCalled()
  print.mockRestore()
})

it('bawaan Bahasa Indonesia; tombol ID/EN mengganti bahasa tanpa menghapus isian', async () => {
  const { useLocaleStore } = await import('@/store/localeStore')
  try {
    expect(host.querySelector('[data-public-locale]')!.textContent).toBe('ID')
    expect(host.textContent).toContain(t('signupStepData'))
    await fill({ 'su-name': 'Nadia' })
    await click(host.querySelector('[data-public-locale]')!.closest('button'))
    expect(host.querySelector('[data-public-locale]')!.textContent).toBe('EN')
    expect(host.textContent).toContain('Your details')
    expect((host.querySelector('#su-name') as HTMLInputElement).value).toBe('Nadia')
  } finally {
    act(() => useLocaleStore.getState().setLocale('id'))
  }
})
