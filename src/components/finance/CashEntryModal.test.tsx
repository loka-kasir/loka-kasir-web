import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createCashEntry, getCashCounterAccounts } from '@/api/cashAccounts'
import type { CashAccount } from '@/api/cashAccounts'
import { setActiveLocale, t } from '@/lib/i18n'
import CashEntryModal from './CashEntryModal'

vi.mock('@/components/ui/Modal', () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }))
vi.mock('@/api/cashAccounts', () => ({ createCashEntry: vi.fn(), getCashCounterAccounts: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }))

const kas = { id: 'a1', name: 'Kas Besar', kind: 'cash', balance: 500000, is_active: true, bank_name: null, account_number: null,
  account_holder: null, opening_balance: 0, sort_order: 0, created_at: '' } as CashAccount

let host: HTMLDivElement
let root: Root
let qc: QueryClient
beforeEach(async () => {
  vi.clearAllMocks();
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setActiveLocale('id')
  vi.mocked(getCashCounterAccounts).mockResolvedValue({ data: { status: true, data: [
    { id: 'acc-transport', code: '6-1300', name: 'Beban Transport', type: 'expense' },
    { id: 'acc-loan', code: '2-1900', name: 'Hutang Pinjaman', type: 'liability' },
  ] } } as never)
  vi.mocked(createCashEntry).mockResolvedValue({ data: { status: true, data: {} } } as never)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  await act(async () => {
    root.render(<QueryClientProvider client={qc}><CashEntryModal account={kas} type="OUT" onClose={() => {}} /></QueryClientProvider>)
    await new Promise(resolve => setTimeout(resolve, 20))
  })
})
afterEach(() => { act(() => root.unmount()); host.remove(); qc.clear() })

function type(element: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const amountInput = () => host.querySelector('input[inputmode="decimal"], input[inputmode="numeric"]') as HTMLInputElement
const submit = () => act(async () => {
  host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await new Promise(resolve => setTimeout(resolve, 20))
})

it('tanpa akun lawan: mengikuti kategori (counter_account_id null)', async () => {
  type(amountInput(), '10000')
  await submit()
  expect(createCashEntry).toHaveBeenCalledWith('a1', expect.objectContaining({ category: 'expense', amount: 10000, counter_account_id: null }), expect.any(String))
})

it('memilih Beban Transport mengirim counter_account_id', async () => {
  const picker = host.querySelector(`button[aria-label="${t('cashAccCounterAccount')}"]`) as HTMLButtonElement
  expect(picker).toBeTruthy()
  // Daftar perkiraan dimuat setelah formulir terbuka.
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)) })
  act(() => picker.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  const option = Array.from(document.querySelectorAll('[role="option"]')).find(el => el.textContent?.includes('Beban Transport')) as HTMLElement
  expect(option).toBeTruthy()
  act(() => option.click())
  type(amountInput(), '50000')
  await submit()
  expect(createCashEntry).toHaveBeenCalledWith('a1', expect.objectContaining({ amount: 50000, counter_account_id: 'acc-transport' }), expect.any(String))
})
