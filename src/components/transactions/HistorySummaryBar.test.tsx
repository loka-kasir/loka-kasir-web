import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { TransactionHistorySummary } from '@/api/transactions'
import { setActiveLocale } from '@/lib/i18n'
import HistorySummaryBar from './HistorySummaryBar'

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setActiveLocale('id')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })

// Shift pelanggan: 3 nota tunai Rp480.000 terselip di antara 10 nota transfer.
const summary: TransactionHistorySummary = {
  transaction_count: 13,
  paid_count: 13,
  paid_total: 1_480_000,
  unpaid_count: 0,
  unpaid_amount: 0,
  void_count: 0,
  paid_by_method: [
    { code: 'TRANSFER', name: 'Transfer', transaction_count: 10, total: 1_000_000 },
    { code: 'CASH', name: 'Tunai', transaction_count: 3, total: 480_000 },
  ],
}

const norm = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ')

function render(props: Partial<Parameters<typeof HistorySummaryBar>[0]> = {}) {
  const onPick = vi.fn()
  act(() => {
    root.render(
      <HistorySummaryBar summary={summary} methodFilter="" onPickMethod={onPick} revenueHidden={false} {...props} />,
    )
  })
  return onPick
}

it('menampilkan total tunai per metode dan klik Tunai menyaring daftar', () => {
  const onPick = render()
  const cash = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Tunai'))!
  expect(norm(cash.textContent)).toMatch(/480\.000/)
  act(() => cash.click())
  expect(onPick).toHaveBeenCalledWith('CASH')
})

it('saat filter Tunai aktif, judulnya menyebut Tunai dan klik lagi kembali ke semua', () => {
  const onPick = render({
    methodFilter: 'CASH',
    summary: { ...summary, paid_count: 3, paid_total: 480_000, transaction_count: 3 },
  })
  expect(host.textContent).toContain('Uang masuk Tunai (lunas)')
  expect(norm(host.querySelector('[data-testid="history-summary-paid"]')?.textContent)).toMatch(/480\.000/)
  const cash = [...host.querySelectorAll('button')].find((b) => b.getAttribute('aria-pressed') === 'true')!
  act(() => cash.click())
  expect(onPick).toHaveBeenCalledWith('')
})

it('omzet disembunyikan dari karyawan: hanya jumlah nota', () => {
  render({ revenueHidden: true, summary: { ...summary, paid_total: 0, paid_by_method: null } })
  expect(host.querySelector('[data-testid="history-summary-paid"]')).toBeNull()
  expect(host.querySelectorAll('button')).toHaveLength(0)
  expect(host.textContent).toContain('Jumlah nota')
})
