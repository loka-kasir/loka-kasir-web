import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getAccountingAddon } from '@/api/accountingAddon'
import { useCanPurchase } from './useAccountingAddon'

vi.mock('@/api/accountingAddon', () => ({ getAccountingAddon: vi.fn() }))

let host: HTMLDivElement
let root: Root
function Probe() { return <p>{useCanPurchase() ? 'boleh' : 'sembunyi'}</p> }
function mount() {
  host = document.createElement('div')
  root = createRoot(host)
  act(() => root.render(<QueryClientProvider client={new QueryClient()}><Probe /></QueryClientProvider>))
}
const answer = (source: string) => vi.mocked(getAccountingAddon).mockResolvedValue({ data: { data: { active: true, trial: false, active_until: null, source, lapsed: false } } } as never)
const waitFor = (text: string) => act(() => vi.waitFor(() => expect(host.textContent).toBe(text)))

beforeEach(() => { vi.clearAllMocks(); (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true })
afterEach(() => act(() => root.unmount()))

it('hides purchases on demo accounts, also while the state is loading', async () => {
  answer('demo')
  mount()
  expect(host.textContent).toBe('sembunyi')
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)) })
  expect(host.textContent).toBe('sembunyi')
})
it('offers purchases to real accounts', async () => {
  answer('paid')
  mount()
  await waitFor('boleh')
})
it('keeps purchases available when the state cannot be loaded', async () => {
  vi.mocked(getAccountingAddon).mockRejectedValue(new Error('offline'))
  mount()
  await waitFor('boleh')
})
