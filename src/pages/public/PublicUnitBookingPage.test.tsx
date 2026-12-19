import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createUnitBooking, getUnitBookingInfo, type PublicUnitBookingInfo } from '@/api/public'
import { setActiveLocale, t } from '@/lib/i18n'
import PublicUnitBookingPage from './PublicUnitBookingPage'

vi.mock('@/api/public', () => ({ getUnitBookingInfo: vi.fn(), createUnitBooking: vi.fn() }))

const info: PublicUnitBookingInfo = {
  business_name: 'Arena PS', business_logo: null, outlet_name: 'Utama', contact_phone: '6281234567890',
  timezone: 'Asia/Jakarta', date: '2026-12-20', today: '2026-12-20', last_date: '2026-12-26',
  server_time: '2026-12-20T01:00:00Z', earliest_start: '2026-12-20T03:00:00Z', slot_minutes: 30, pay_now: true,
  units: [
    { id: 'u1', name: 'C1_PlayStation 5', busy: [{ start_at: '2026-12-20T05:00:00Z', end_at: '2026-12-20T07:00:00Z', kind: 'booked' }],
      product: { name: 'PS5 per jam', mode: 'METER', price: 12000, package_minutes: 0, durations: [60, 120, 180] } },
    { id: 'u2', name: 'Meja Biliar', busy: [], product: null },
  ],
}

let host: HTMLDivElement, root: Root, client: QueryClient
const tick = () => new Promise((r) => setTimeout(r, 30))
const type = (el: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}
const button = (text: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement
const slot = (time: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent === time) as HTMLButtonElement
const click = async (el: HTMLElement) => { await act(async () => { el.click(); await tick() }) }

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  setActiveLocale('id')
  vi.mocked(getUnitBookingInfo).mockResolvedValue({ data: { data: info } } as never)
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/unit/tok/booking?unit=u1']}>
          <Routes>
            <Route path="/unit/:token/booking" element={<PublicUnitBookingPage />} />
            <Route path="/unit-booking/:token" element={<p>manage page</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await tick()
  })
  await act(async () => { await tick() })
})
afterEach(async () => {
  await act(async () => root.unmount()); host.remove(); client.clear(); vi.clearAllMocks()
})

it('walks unit → duration → time → details and books with QRIS', async () => {
  const text = host.textContent ?? ''
  expect(text).toContain('C1_PlayStation 5')
  expect(text).toContain(t('unbNotBookable'))
  expect(text).toContain(t('unbBookedCount', { n: 1 }))
  // Unit dari ?unit= sudah terpilih; durasi bawaan 2 jam.
  expect(button('2 jam').getAttribute('aria-pressed')).toBe('true')
  // 12.00 terisi; 10.00 kosong.
  expect(slot('12.00')).toBeUndefined()
  expect(host.querySelector('[aria-disabled]')?.textContent).toContain('10.30')
  await click(slot('10.00'))
  expect(host.textContent).toContain(t('unbSummaryEstimate'))
  expect(host.textContent).toContain(t('unbPayNow'))

  await act(async () => {
    type(host.querySelector('input[autocomplete="name"]') as HTMLInputElement, 'Rizky')
    type(host.querySelector('input[autocomplete="tel"]') as HTMLInputElement, '0812 3456 7890')
    await tick()
  })
  vi.mocked(createUnitBooking).mockResolvedValue({ data: { data: { manage_token: 'm1', pay_order_id: 'o1' } } } as never)
  const submit = host.querySelector('button[type="submit"]') as HTMLButtonElement
  expect(submit.textContent).toContain('24.000')
  await click(submit)
  expect(createUnitBooking).toHaveBeenCalledWith('tok', {
    table_id: 'u1', start_at: '2026-12-20T10:00:00+07:00', minutes: 120,
    customer_name: 'Rizky', customer_phone: '0812 3456 7890', note: undefined, pay_now: true,
  })
  expect(host.textContent).toContain('manage page')
})

it('lets the booker pay at the cashier instead', async () => {
  await click(slot('10.00'))
  await click(button(t('unbPayLater')))
  await act(async () => {
    type(host.querySelector('input[autocomplete="name"]') as HTMLInputElement, 'Rizky')
    type(host.querySelector('input[autocomplete="tel"]') as HTMLInputElement, '081234567890')
    await tick()
  })
  const submit = host.querySelector('button[type="submit"]') as HTMLButtonElement
  expect(submit.textContent).toBe(t('unbSubmit'))
  vi.mocked(createUnitBooking).mockResolvedValue({ data: { data: { manage_token: 'm1', pay_order_id: null } } } as never)
  await click(submit)
  expect(vi.mocked(createUnitBooking).mock.calls[0][1].pay_now).toBe(false)
})
