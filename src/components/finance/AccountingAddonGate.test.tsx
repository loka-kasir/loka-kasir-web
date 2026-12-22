import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getAccountingAddon, type AccountingAddonState } from '@/api/accountingAddon'
import { setActiveLocale, t } from '@/lib/i18n'
import AccountingAddonGate from './AccountingAddonGate'

vi.mock('@/api/accountingAddon', async (orig) => ({ ...(await orig<object>()), getAccountingAddon: vi.fn() }))
vi.mock('@/components/layout/Header', () => ({ default: ({ title }: { title: string }) => <h1>{title}</h1> }))
vi.mock('@/hooks/useSubscriptionPrices', () => ({ useSubscriptionPrices: () => ({ displayOf: (p: string) => (p === 'accounting' ? 'Rp29.000' : '') }) }))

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

const base: AccountingAddonState = { active: false, trial: false, active_until: null, source: '', lapsed: false }

async function render(state: AccountingAddonState | Error) {
  if (state instanceof Error) vi.mocked(getAccountingAddon).mockRejectedValue(state)
  else vi.mocked(getAccountingAddon).mockResolvedValue({ data: { status: true, data: state } } as never)
  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}><MemoryRouter initialEntries={['/accounting/balance-sheet']}>
        <AccountingAddonGate><p>ISI NERACA</p></AccountingAddonGate>
      </MemoryRouter></QueryClientProvider>,
    )
    await new Promise((r) => setTimeout(r, 20))
  })
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20))
  })
}

it('belum pernah punya add-on: kartu penawaran, bukan halamannya', async () => {
  await render(base)
  expect(host.textContent).not.toContain('ISI NERACA')
  expect(host.textContent).toContain(t('accAddonTitle'))
  expect(host.textContent).toContain('Rp29.000')
  // Tetap terlihat sebagai halaman Neraca, dengan header dan jarak yang sama.
  expect(host.querySelector('h1')?.textContent).toBe(t('navAccBalanceSheet'))
  expect(host.querySelector('.page-content section')).not.toBeNull()
})

it('trial atau dibayar: halaman tampil', async () => {
  await render({ ...base, active: true, trial: true })
  expect(host.textContent).toContain('ISI NERACA')
  expect(host.textContent).not.toContain(t('accAddonBuy'))
})

it('akun demo: halaman tampil tanpa pita dan tanpa ajakan membeli', async () => {
  await render({ ...base, active: true, source: 'demo' })
  expect(host.textContent).toBe('ISI NERACA')
})

it('masa gratis pengguna lama: halaman tampil dengan pita gratis', async () => {
  await render({ ...base, active: true, source: 'grandfather', active_until: '2027-03-31T17:00:00Z' })
  expect(host.textContent).toContain('ISI NERACA')
  expect(host.textContent).toContain(t('accAddonSeePlan'))
  // Batas eksklusif 1 Apr 00.00 WIB tampil sebagai hari terakhirnya, 31 Mar.
  expect(host.textContent).toMatch(/31 Mar/)
  expect(host.textContent).not.toMatch(/\b1 Apr/)
})

it('add-on berakhir: data lama tetap bisa dibaca', async () => {
  await render({ ...base, lapsed: true, active_until: '2027-01-01T00:00:00Z', source: 'paid' })
  expect(host.textContent).toContain('ISI NERACA')
  expect(host.textContent).toContain(t('accAddonLapsed'))
})

it('keadaan tidak terbaca: halaman tetap tampil (server penjaganya)', async () => {
  await render(new Error('network'))
  expect(host.textContent).toContain('ISI NERACA')
})
