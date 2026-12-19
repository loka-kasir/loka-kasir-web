import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cancelUnitBooking, getUnitBooking, type PublicUnitBooking } from '@/api/public'
import { setActiveLocale, t } from '@/lib/i18n'
import UnitBookingManagePage from './UnitBookingManagePage'

vi.mock('@/api/public', () => ({
  getUnitBooking: vi.fn(), payUnitBooking: vi.fn(), cancelUnitBooking: vi.fn(),
  payPickupOrder: vi.fn(() => new Promise(() => {})), claimPickupPayment: vi.fn(),
}))
vi.mock('./PublicMenuPage', () => ({ PickupPay: ({ orderId }: { orderId: string }) => <p>qris {orderId}</p> }))

const booking: PublicUnitBooking = {
  manage_token: 'm1', manage_url: 'https://lokakasir.id/unit-booking/m1', board_url: 'https://lokakasir.id/unit/tok',
  business_name: 'Arena PS', business_logo: null, outlet_name: 'Utama', contact_phone: '6281234567890',
  timezone: 'Asia/Jakarta', unit_name: 'C1_PlayStation 5', product_name: 'PS5 per jam', mode: 'METER',
  customer_name: 'Rizky', start_at: '2026-12-20T03:00:00Z', end_at: '2026-12-20T05:00:00Z', minutes: 120,
  status: 'BOOKED', estimate: 24000, paid_amount: 0, pay_order_id: null, payment_claimed: false,
  can_pay: true, can_cancel: true,
}

let host: HTMLDivElement, root: Root, client: QueryClient
const tick = () => new Promise((r) => setTimeout(r, 30))
const button = (text: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement
async function render(b: PublicUnitBooking, path = '/unit-booking/m1') {
  vi.mocked(getUnitBooking).mockResolvedValue({ data: { data: b } } as never)
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <Routes><Route path="/unit-booking/:token" element={<UnitBookingManagePage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await tick()
  })
  await act(async () => { await tick() })
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  setActiveLocale('id')
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
})
afterEach(async () => {
  await act(async () => root.unmount()); host.remove(); client.clear(); vi.clearAllMocks()
})

it('tells an unpaid booker what to do on arrival and lets them cancel', async () => {
  await render(booking)
  const text = host.textContent ?? ''
  expect(text).toContain(t('unbStatusBooked'))
  expect(text).toContain(t('unbStatusBookedBody', { name: 'Rizky' }))
  expect(text).toContain('C1_PlayStation 5')
  expect(button(t('unbPayButton', { amount: '' }).trim()).textContent?.replace(/\s/g, '')).toContain('Rp24.000')

  vi.mocked(cancelUnitBooking).mockResolvedValue({ data: { data: { ...booking, status: 'CANCELED', can_cancel: false, can_pay: false } } } as never)
  await act(async () => { button(t('unbCancel')).click(); await tick() })
  expect(host.textContent).toContain(t('unbCancelConfirm'))
  const confirm = [...host.querySelectorAll('button')].filter((b) => b.textContent === t('unbCancel')).pop()!
  await act(async () => { confirm.click(); await tick() })
  expect(cancelUnitBooking).toHaveBeenCalledWith('m1')
  expect(host.textContent).toContain(t('unbStatusCanceled'))
  expect(host.textContent).not.toContain(t('unbPayButton', { amount: '' }).trim())
})

it('shows a paid booking with nothing left to pay', async () => {
  await render({ ...booking, paid_amount: 24000, can_pay: false, can_cancel: false })
  expect(host.textContent).toContain(t('unbStatusPaid'))
  expect(host.textContent).toContain(t('unbToPayAtCashier'))
  expect(host.textContent).toMatch(/Rp\s?0/)
  expect(host.textContent).not.toContain(t('unbCancel'))
})

it('opens the QRIS screen straight after booking with pay now', async () => {
  await render({ ...booking, pay_order_id: 'o1', can_pay: true }, '/unit-booking/m1?pay=1')
  expect(host.textContent).toContain('qris o1')
})
