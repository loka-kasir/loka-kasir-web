import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MainLayout from './MainLayout'
import { getActiveMembership } from '@/api/membership'
import { setActiveLocale } from '@/lib/i18n'
import { useAuthStore } from '@/store/authStore'
import { useSubscriptionStore } from '@/store/subscriptionStore'
import type { AuthUser, Membership } from '@/types'

vi.mock('@/api/membership', () => ({ getActiveMembership: vi.fn(), getUpgradePreview: vi.fn() }))
vi.mock('./Sidebar', () => ({ default: () => <nav>menu lengkap</nav> }))
vi.mock('./CommandPalette', () => ({ default: () => null }))
vi.mock('./MobileNavigation', () => ({ default: () => null }))

const ended = '2026-12-20T07:30:00Z'
const membership = (o: Partial<Membership> = {}): Membership =>
  ({ id: 'm', type: 'trial', tier: 'expired', status: 'expired', is_active: false, start_date: ended, end_date: ended, closes_at: ended, days_remaining: 0, is_pro: false, ...o })
const active = membership({ type: 'pro', tier: 'pro', status: 'active', is_active: true, end_date: new Date(Date.now() + 86_400_000).toISOString(), closes_at: null, is_pro: true })

let host: HTMLDivElement
let root: Root
async function open(path: string, m: Membership, role = 'OWNER') {
  useAuthStore.setState({
    token: 't',
    user: { role: { code: role, name: role }, permissions: [], business: { business_name: 'Toko Uji', membership: m } } as unknown as AuthUser,
  })
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[path]}>
          <Routes><Route path="/" element={<MainLayout />}><Route index element={<p>isi</p>} /><Route path="*" element={<p>isi {path}</p>} /></Route></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  })
}
const serverSays = (m: Membership) => vi.mocked(getActiveMembership).mockResolvedValue({ data: { data: m } } as never)
const text = () => host.textContent ?? ''

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setActiveLocale('id')
  useSubscriptionStore.getState().reset()
  serverSays(membership())
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  useAuthStore.setState({ user: null, token: null })
  useSubscriptionStore.getState().reset()
})

describe('closed business', () => {
  it('replaces every page and names the hour it ended', async () => {
    await open('/transactions', membership())
    expect(text()).not.toContain('isi')
    expect(text()).not.toContain('menu lengkap')
    expect(text()).toContain('Berakhir Minggu, 20 Desember 2026 pukul 14.30 WIB')
    for (const label of ['Perpanjang', 'Unduh data', 'Hubungi admin', 'Cek status', 'Keluar']) expect(text()).toContain(label)
  })

  it.each(['/membership', '/reports/master-export'])('keeps %s open for the owner', async path => {
    await open(path, membership())
    expect(text()).toContain(`isi ${path}`)
    expect(text()).not.toContain('menu lengkap')
  })

  it.each(['/', '/membership', '/reports/master-export'])('staff only see the message at %s', async path => {
    await open(path, membership(), 'KASIR')
    expect(text()).not.toContain('isi')
    expect(text()).toContain('Minta pemilik toko memperpanjang')
    expect(text()).not.toContain('Unduh data')
  })

  it('opens again as soon as the server says it is paid', async () => {
    serverSays(active)
    await open('/transactions', membership())
    await vi.waitFor(async () => { await act(async () => {}); expect(text()).toContain('isi /transactions') })
    expect(text()).toContain('menu lengkap')
  })

  it('stays open with a dated notice until the closing time', async () => {
    const soon = membership({ closes_at: '2099-01-04T17:00:00Z' })
    serverSays(soon)
    await open('/transactions', soon)
    expect(text()).toContain('isi /transactions')
    expect(text()).toContain('Akses ditutup Senin, 5 Januari 2099 pukul 00.00 WIB')
  })
})
