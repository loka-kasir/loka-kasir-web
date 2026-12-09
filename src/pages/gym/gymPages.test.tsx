import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { MemberDetail } from '@/api/gym'

vi.mock('lottie-react', () => ({ default: () => null }))
vi.mock('@/components/layout/Header', () => ({ default: ({ title }: { title: string }) => <h1>{title}</h1> }))
vi.mock('@/hooks/usePermissions', async (orig) => ({
  ...(await orig<typeof import('@/hooks/usePermissions')>()),
  usePermissions: () => ({ can: () => true, canAny: () => true }),
}))
vi.mock('@/api/employees', () => ({
  getEmployees: vi.fn(async () => ({ data: { data: [{ id: 'e1', name: 'coach andi', is_active: true }] } })),
}))
vi.mock('@/api/gym', async (orig) => ({
  ...(await orig<typeof import('@/api/gym')>()),
  getGymMembers: vi.fn(async () => ({
    items: [{ customer_id: 'c1', name: 'raka pratama', phone: '0813', card_code: 'ZQWX', photo_url: null, access_id: 'a1',
      access_name: 'private 8x', status: 'ACTIVE', active_until: '2027-01-13', days_left: 38, last_check_in: null, coach_name: 'coach andi' }],
    total: 1, counts: { active: 1, expiring: 0, expired: 0, frozen: 0, upcoming: 0 },
  })),
  getGymMember: vi.fn(),
  getGymCheckIns: vi.fn(async () => ({ items: [], total: 0 })),
  setGymPrivateSlots: vi.fn(async () => ({})),
  getSignupSettings: vi.fn(async () => ({ bank_name: 'BCA', account_number: '123', account_holder: 'Athena',
    coaches: [{ id: 'e1', name: 'coach andi', visible: true }, { id: 'e2', name: 'coach bela', visible: false }] })),
}))

const api = await import('@/api/gym')
const { default: GymMembersPage } = await import('./GymMembersPage')
const { default: GymMemberDetailPage } = await import('./GymMemberDetailPage')
const { default: GymSignupSettingsPage } = await import('./GymSignupSettingsPage')

const detail: MemberDetail = {
  customer_id: 'c1', name: 'raka pratama', phone: '0813', card_code: 'ZQWX', photo_url: null,
  accesses: [{ access_id: 'a1', access_name: 'private 8x', status: 'ACTIVE', active_from: '2026-11-15', active_until: '2027-01-13',
    days_left: 38, visits_allowed: 8, visits_used: 4, current_period_id: 'p1', frozen_until: null, coach_id: 'e1', coach_name: 'coach andi' }],
  periods: [], freezes: [], last_check_in: null, visits_this_month: 0,
  private_slots: [{ access_id: 'a1', weekday: 2, start_minute: 960, duration_minutes: 60 }, { access_id: 'a1', weekday: 4, start_minute: 960, duration_minutes: 60 }],
}

let host: HTMLDivElement, root: Root
const tick = () => new Promise((r) => setTimeout(r, 30))

async function mount(path: string, route: string, element: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={element} /></Routes></MemoryRouter>
      </QueryClientProvider>,
    )
  })
  for (let i = 0; i < 3; i++) await act(async () => { await tick() })
}

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.mocked(api.getGymMember).mockResolvedValue(detail)
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); document.body.innerHTML = '' })

it('daftar murid: tab status dengan jumlah, paket, coach', async () => {
  await mount('/gym/members', '/gym/members', <GymMembersPage />)
  expect(host.querySelector('[data-gym-tab=ACTIVE]')!.textContent).toContain('(1)')
  expect(host.textContent).toContain('Raka Pratama')
  expect(host.textContent).toContain('Coach Andi')
})

it('detail murid: jadwal private tampil dan disimpan per paket', async () => {
  await mount('/gym/members/c1', '/gym/members/:id', <GymMemberDetailPage />)
  expect([...host.querySelectorAll('[data-private-line]')].map(e => e.textContent)).toEqual(['Sel, Kam · 16.00–17.00'])
  await act(async () => { (host.querySelector('[data-private-edit]') as HTMLButtonElement).click() })
  // Tambah Jumat ke baris yang sama, lalu simpan.
  await act(async () => { (document.querySelector('[data-private-day="0-5"]') as HTMLButtonElement).click() })
  const save = [...document.querySelectorAll('button[type=submit]')].pop() as HTMLButtonElement
  await act(async () => { save.click(); await tick() })
  expect(api.setGymPrivateSlots).toHaveBeenCalledWith('c1', 'a1', [
    { weekday: 2, start_minute: 960, duration_minutes: 60 },
    { weekday: 4, start_minute: 960, duration_minutes: 60 },
    { weekday: 5, start_minute: 960, duration_minutes: 60 },
  ])
})

it('pengaturan daftar online: rekening dan coach yang tampil', async () => {
  await mount('/gym/signup-settings', '/gym/signup-settings', <GymSignupSettingsPage />)
  const boxes = host.querySelectorAll<HTMLInputElement>('[data-signup-coach] input')
  expect([...boxes].map(b => b.checked)).toEqual([true, false])
  expect(host.querySelector<HTMLInputElement>('input')!.value).toBe('BCA')
})
