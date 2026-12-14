import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { updateCashAccount } from '@/api/cashAccounts'
import type { CashAccount } from '@/api/cashAccounts'
import { setActiveLocale } from '@/lib/i18n'
import CashAccountFormModal from './CashAccountFormModal'

vi.mock('@/components/ui/Modal', () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }))
vi.mock('@/api/cashAccounts', () => ({ createCashAccount: vi.fn(), updateCashAccount: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }))

const bank = {
  id: 'b1', name: 'Bank Mandiri', kind: 'bank', balance: 7224200, is_active: true, bank_name: 'Mandiri', account_number: '123',
  account_holder: 'CV', opening_balance: 7224200, opening_date: '2026-10-31', sort_order: 0, created_at: '2026-12-14T09:45:00+08:00',
} as CashAccount

let host: HTMLDivElement
let root: Root
let qc: QueryClient
beforeEach(() => {
  vi.clearAllMocks();
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setActiveLocale('id')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  vi.mocked(updateCashAccount).mockResolvedValue({ data: { status: true, data: bank } } as never)
})
afterEach(() => { act(() => root.unmount()); host.remove(); qc.clear() })

const render = (account: CashAccount) => act(() => root.render(<QueryClientProvider client={qc}>
  <CashAccountFormModal account={account} onClose={vi.fn()} />
</QueryClientProvider>))
const dateInput = () => host.querySelector('#cash-opening-date') as HTMLInputElement
const submit = () => act(async () => {
  host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await new Promise(resolve => setTimeout(resolve, 20))
})

it('keeps the saved opening date and sends it back', async () => {
  render(bank)
  expect(dateInput().value).toBe('2026-10-31')
  await submit()
  expect(updateCashAccount).toHaveBeenCalledWith('b1', expect.objectContaining({ opening_balance: 7224200, opening_date: '2026-10-31' }))
})

it('sends an empty date for an account created before the field existed', async () => {
  render({ ...bank, opening_date: undefined })
  expect(dateInput().value).toBe('')
  await submit()
  expect(updateCashAccount).toHaveBeenCalledWith('b1', expect.objectContaining({ opening_date: '' }))
})
