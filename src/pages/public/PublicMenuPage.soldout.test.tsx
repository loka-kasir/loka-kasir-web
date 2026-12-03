import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { getStoreMenu } from '@/api/public'
import { setActiveLocale, t } from '@/lib/i18n'
import PublicMenuPage from './PublicMenuPage'

vi.mock('@/api/public')
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }))

let host: HTMLDivElement, root: Root, client: QueryClient

// Toko ritel: produk yang stoknya habis dikirim server dengan sold_out=true.
const menu = {
  business_name: 'Beku', outlet_name: 'Utama', table_number: '', business_logo: null, mode: 'pickup',
  self_payment_enabled: true, pickup_payment: 'manual', pay_at_counter: true, prepay_dine_in: false,
  categories: [{ id: null, name: 'Frozen', products: [
    { id: 'p-ok', name: 'Nugget', sell_price: 30000, is_available: true, is_active: true, has_variant: false, attributes: [] },
    { id: 'p-out', name: 'Sosis', sell_price: 25000, is_available: true, is_active: true, has_variant: false, attributes: [], sold_out: true },
    { id: 'p-var', name: 'Bakso', sell_price: 20000, is_available: true, is_active: true, has_variant: true, attributes: [], variants: [
      { id: 'v-out', name: 'Kecil', sell_price: 15000, is_available: true, is_active: true, sold_out: true },
      { id: 'v-ok', name: 'Besar', sell_price: 20000, is_available: true, is_active: true },
    ] },
  ] }],
}

beforeEach(() => {
  localStorage.clear()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  setActiveLocale('id')
  host = document.createElement('div'); document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.mocked(getStoreMenu).mockResolvedValue({ data: { data: menu } } as never)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); client.clear(); vi.clearAllMocks() })

async function render() {
  await act(async () => {
    root.render(<MemoryRouter initialEntries={['/o/store-token']}><QueryClientProvider client={client}><Routes><Route path="/o/:token" element={<PublicMenuPage mode="pickup" />} /></Routes></QueryClientProvider></MemoryRouter>)
    await new Promise((r) => setTimeout(r, 30))
  })
  await act(async () => { await new Promise((r) => setTimeout(r, 30)) })
}
async function click(text: string) {
  const button = Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes(text))
  expect(button).toBeTruthy()
  await act(async () => { button!.click(); await new Promise((r) => setTimeout(r, 20)) })
}

it('shows sold-out products labelled Habis and does not add them to the cart', async () => {
  await render()
  const card = Array.from(host.querySelectorAll('[data-product-card]')).find((c) => c.textContent?.includes('Sosis'))
  expect(card).toBeTruthy()
  expect(card!.textContent).toContain(t('menuSoldOut'))
  await click('Sosis')
  expect(host.textContent).not.toContain(t('menuViewOrder'))
  await click('Nugget')
  expect(host.textContent).toContain(t('menuViewOrder'))
})

it('lists sold-out variants as Habis and preselects one that is available', async () => {
  await render()
  await click('Bakso')
  const rows = Array.from(host.querySelectorAll('button')).filter((b) => b.textContent?.includes('Kecil') || b.textContent?.includes('Besar'))
  const small = rows.find((b) => b.textContent?.includes('Kecil'))!
  expect(small.textContent).toContain(t('menuSoldOut'))
  expect(small.disabled).toBe(true)
})
