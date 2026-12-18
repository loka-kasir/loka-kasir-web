import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getAccountingAddon } from '@/api/accountingAddon'
import { setActiveLocale } from '@/lib/i18n'
import type { Outlet } from '@/types'
import ProCheckoutAddons from './ProCheckoutAddons'
import { cartBundle, cartTotal, EMPTY_CART, type ProCheckoutCart } from './proCheckoutCart'

vi.mock('@/api/accountingAddon', async (orig) => ({ ...(await orig<object>()), getAccountingAddon: vi.fn() }))
const PRICES: Record<string, number> = { outlet: 50000, 'outlet-yearly': 500000, accounting: 29000, 'accounting-yearly': 290000 }
vi.mock('@/hooks/useSubscriptionPrices', () => ({
  useSubscriptionPrices: () => ({ priceOf: (p: string) => (p in PRICES ? { charge_amount: PRICES[p] } : undefined) }),
}))

let host: HTMLDivElement
let root: Root
let qc: QueryClient
beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setActiveLocale('id')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(() => { act(() => root.unmount()); host.remove(); qc.clear() })

const outlet = (id: string, name: string, status: string) =>
  ({ id, name, subscription_status: status, subscription_end_date: null, created_at: '2026-01-01' }) as unknown as Outlet

async function flush() {
  await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
}

async function render(source: string) {
  vi.mocked(getAccountingAddon).mockResolvedValue({
    data: { status: true, data: { active: source !== '', trial: false, active_until: '2027-01-18', source, lapsed: false } },
  } as never)
  let cart: ProCheckoutCart = EMPTY_CART
  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <ProCheckoutAddons
          yearly={false}
          addOnOutlets={[outlet('o2', 'Cabang Timur', 'expired')]}
          verticalCode="KULINER"
          onChange={(c) => { cart = c }}
        />
      </QueryClientProvider>,
    )
  })
  await flush()
  await flush()
  return () => cart
}

it('outlet tambahan ikut otomatis; Akuntansi dicentang menambah total', async () => {
  const cart = await render('')
  expect(host.textContent).toContain('Cabang Timur')
  expect(cart().outletIds).toEqual(['o2'])
  expect(cart().accounting).toBe(false)
  expect(cartTotal(cart())).toBe(50000)

  const acc = host.querySelector('[data-testid="co-accounting"]') as HTMLButtonElement
  await act(async () => { acc.click() })
  expect(cart().accounting).toBe(true)
  expect(cartTotal(cart())).toBe(79000)

  const box = host.querySelector('input[type="checkbox"]') as HTMLInputElement
  await act(async () => { box.click() })
  expect(cart().outletIds).toEqual([])
  expect(cartTotal(cart())).toBe(29000)
})

it('add-on Akuntansi berbayar yang sedang aktif ikut diperpanjang', async () => {
  const cart = await render('paid')
  expect(cart().accounting).toBe(true)
})

it('bundle menggabungkan outlet lama dan outlet baru, kosong → tanpa bundle', () => {
  expect(cartBundle(EMPTY_CART, [])).toBeUndefined()
  expect(
    cartBundle({ ...EMPTY_CART, accounting: true, memberTier: 'member-400', outletIds: ['o2'] }, ['baru']),
  ).toEqual({ accounting: true, member_tier: 'member-400', outlet_ids: ['o2', 'baru'] })
})
