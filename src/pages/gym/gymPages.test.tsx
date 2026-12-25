import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { MemberDetail } from '@/api/gym'
import { ymd } from './gymShared'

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
    total: 1, counts: { active: 1, expiring: 0, expired: 0, frozen: 0, upcoming: 0, inactive: 1 },
  })),
  getGymMember: vi.fn(),
  getGymCheckIns: vi.fn(async () => ({ items: [], total: 0 })),
  setGymPrivateSlots: vi.fn(async () => ({})),
  getSignupSettings: vi.fn(async () => ({ bank_name: 'BCA', account_number: '123', account_holder: 'Athena',
    coaches: [{ id: 'e1', name: 'coach andi', visible: true }, { id: 'e2', name: 'coach bela', visible: false }] })),
  getCoachRecap: vi.fn(async () => []),
  getSessionRates: vi.fn(async () => ({
    rates: [
      { target_type: 'ACCESS', target_id: 'p2', name: 'private 2', rate: 45000, rate_basis: 'STUDENT', meeting_minutes: 60, late_penalty: 0, late_after_minutes: 0 },
      // Server lama: tanpa rate_basis.
      { target_type: 'ACCESS', target_id: 'p1', name: 'private 1', rate: 65000, meeting_minutes: 60, late_penalty: 0, late_after_minutes: 0 },
    ],
    accesses: [{ id: 'p1', name: 'private 1' }, { id: 'p2', name: 'private 2' }],
    classes: [],
  })),
  saveSessionRates: vi.fn(async () => ({ rates: [], accesses: [], classes: [] })),
  getGymPlans: vi.fn(async () => []),
  getClassTemplates: vi.fn(async () => [{ id: 't1', outlet_id: null, name: 'renang dewasa', description: null, location: 'Kolam Senayan',
    location_url: 'https://maps.app.goo.gl/senayan', trainer_id: null, trainer_name: null, access_id: null, access_name: null, capacity: 10, duration_minutes: 60, weekdays: [6],
    start_minute: 420, cancel_cutoff_hours: 2, is_active: true }]),
  getClassSessions: vi.fn(async () => [{ id: 's1', template_id: 't1', name: 'renang dewasa', location: 'Kolam GBK', session_location: 'Kolam GBK',
    location_url: 'https://maps.app.goo.gl/gbk', session_location_url: 'https://maps.app.goo.gl/gbk',
    trainer_id: null, trainer_name: null, date: '2026-12-19', start_time: '07:00', end_time: '08:00', capacity: 10, booked: 2, attended: 0,
    spots_left: 8, status: 'SCHEDULED' }]),
  saveClassTemplate: vi.fn(async () => ({})),
  setClassSessionLocation: vi.fn(async () => ({})),
  generateClassSessions: vi.fn(async () => 8),
  deleteClassSession: vi.fn(async () => ({})),
  deleteClassTemplate: vi.fn(async () => ({})),
  getClassCleanup: vi.fn(async () => ({ cancelled: 2, deleted_classes: 235, bookings: 0 })),
  cleanupClassSessions: vi.fn(async () => ({ cancelled: 0, deleted_classes: 235, bookings: 0 })),
  addGymPeriod: vi.fn(async () => ({})),
}))

const api = await import('@/api/gym')
const { default: GymMembersPage } = await import('./GymMembersPage')
const { default: GymMemberDetailPage } = await import('./GymMemberDetailPage')
const { default: GymSignupSettingsPage } = await import('./GymSignupSettingsPage')
const { default: GymCoachesPage } = await import('./GymCoachesPage')
const { default: GymClassesPage } = await import('./GymClassesPage')
const { useAuthStore } = await import('@/store/authStore')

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

it('tab Jarang latihan: menyaring di server dan menyebut yang belum pernah datang', async () => {
  await mount('/gym/members', '/gym/members', <GymMembersPage />)
  const tab = host.querySelector('[data-gym-tab=INACTIVE]') as HTMLButtonElement
  expect(tab.textContent).toBe('Jarang latihan (1)')
  expect(host.textContent).not.toContain('Belum pernah datang')
  await act(async () => { tab.click(); await tick() })
  for (let i = 0; i < 3; i++) await act(async () => { await tick() })
  expect(tab.getAttribute('aria-pressed')).toBe('true')
  expect(vi.mocked(api.getGymMembers)).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'INACTIVE' }))
  expect(host.textContent).toContain('Belum pernah datang')
})

it('server lama tanpa hitungan jarang latihan: tabnya disembunyikan', async () => {
  vi.mocked(api.getGymMembers).mockResolvedValueOnce({ items: [], total: 0,
    counts: { active: 0, expiring: 0, expired: 0, frozen: 0, upcoming: 0 } })
  await mount('/gym/members', '/gym/members', <GymMembersPage />)
  expect(host.querySelector('[data-gym-tab=INACTIVE]')).toBeNull()
  expect(host.querySelector('[data-gym-tab=FROZEN]')).not.toBeNull()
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

it('tarif honor: paket per murid hadir tampil dan terkirim', async () => {
  useAuthStore.setState({ user: { role: { code: 'OWNER' } } } as never)
  await mount('/gym/coaches', '/gym/coaches', <GymCoachesPage />)
  const selects = host.querySelectorAll<HTMLSelectElement>('[data-rate-basis]')
  // Urutan baris = urutan paket: private 1 (server lama → per pertemuan), private 2 (per murid).
  expect([...selects].map(s => s.value)).toEqual(['MEETING', 'STUDENT'])
  // Ubah private 1 ke per murid hadir, lalu simpan.
  await act(async () => {
    selects[0].value = 'STUDENT'
    selects[0].dispatchEvent(new Event('change', { bubbles: true }))
  })
  const save = host.querySelector<HTMLButtonElement>('[data-session-rates] > button')!
  await act(async () => { save.click(); await tick() })
  const sent = vi.mocked(api.saveSessionRates).mock.calls[0][0]
  expect(Object.fromEntries(sent.map(r => [r.target_id, r.rate_basis]))).toEqual({ p1: 'STUDENT', p2: 'STUDENT' })
})

it('kelas: lokasi latihan dan link peta tampil, tersimpan, dan bisa diganti per sesi', async () => {
  const { t } = await import('@/lib/i18n')
  await mount('/gym/classes', '/gym/classes', <GymClassesPage />)
  expect(host.textContent).toContain('Kolam Senayan')
  expect(host.textContent).toContain('Kolam GBK')
  const links = [...host.querySelectorAll('a')].map((a) => a.getAttribute('href'))
  expect(links).toContain('https://maps.app.goo.gl/senayan')
  expect(links).toContain('https://maps.app.goo.gl/gbk')
  // Ganti lokasi sesi: kosongkan keduanya = ikut lokasi kelas.
  const change = [...host.querySelectorAll('button')].find((b) => b.textContent === t('gcSessionLocation'))!
  await act(async () => { change.click(); await tick() })
  const setInput = (el: HTMLInputElement, v: string) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const dialogInputs = () => [...document.querySelectorAll('input')].filter((i) => i.value === 'Kolam GBK' || i.value === 'https://maps.app.goo.gl/gbk')
  await act(async () => { for (const i of dialogInputs()) setInput(i, ''); await tick() })
  const save = [...document.querySelectorAll('button[type=submit]')].at(-1) as HTMLButtonElement
  await act(async () => { save.click(); await tick() })
  expect(api.setClassSessionLocation).toHaveBeenCalledWith('s1', null, null)
  // Form kelas mengirim nama dan link.
  const row = [...host.querySelectorAll('tr')].find((r) => r.textContent?.includes('Kolam Senayan'))!
  await act(async () => { (row as HTMLElement).click(); await tick() })
  expect([...document.querySelectorAll('input')].some((i) => i.value === 'https://maps.app.goo.gl/senayan')).toBe(true)
  const submit = [...document.querySelectorAll('button[type=submit]')].at(-1) as HTMLButtonElement
  await act(async () => { submit.click(); await tick() })
  expect(vi.mocked(api.saveClassTemplate).mock.calls[0][0]).toMatchObject({
    location: 'Kolam Senayan', location_url: 'https://maps.app.goo.gl/senayan',
  })
})

const setValue = (el: HTMLInputElement, v: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d) }
const submitLast = async () => {
  const b = [...document.querySelectorAll('button[type=submit]')].at(-1) as HTMLButtonElement
  await act(async () => { b.click(); await tick() })
}

it('kelas: jadwal bisa dibuat dari tanggal lampau dan rentangnya bisa digeser mundur', async () => {
  const { t } = await import('@/lib/i18n')
  await mount('/gym/classes', '/gym/classes', <GymClassesPage />)
  const open = [...host.querySelectorAll('button')].find(b => b.textContent === t('gcGenerate'))!
  await act(async () => { open.click(); await tick() })
  const date = document.querySelector<HTMLInputElement>('input[type=date]')!
  expect(date.min).toBe(daysAgo(92))
  await act(async () => { setValue(date, daysAgo(24)); await tick() })
  expect(document.body.textContent).toContain(t('gcFromPastHint'))
  await submitLast()
  expect(api.generateClassSessions).toHaveBeenCalledWith('t1', daysAgo(24), 4)
  // Rentang sebelumnya: 14 hari lalu s.d. kemarin.
  const prev = host.querySelector<HTMLButtonElement>(`[aria-label="${t('gcPrevDays')}"]`)!
  await act(async () => { prev.click(); await tick() })
  expect(api.getClassSessions).toHaveBeenLastCalledWith(daysAgo(14), daysAgo(1))
})

it('kelas: sesi dihapus setelah dikonfirmasi; yang punya peserta hadir tidak punya tombol hapus', async () => {
  const { useConfirmStore } = await import('@/lib/confirm')
  const { t } = await import('@/lib/i18n')
  const [base] = await api.getClassSessions('', '')
  vi.mocked(api.getClassSessions).mockResolvedValueOnce([base, { ...base, id: 's2', attended: 1 }, { ...base, id: 's3', status: 'CANCELLED', booked: 0 }])
  await mount('/gym/classes', '/gym/classes', <GymClassesPage />)
  expect([...host.querySelectorAll('[data-delete-session]')].map(e => e.getAttribute('data-delete-session'))).toEqual(['s1', 's3'])
  const del = () => host.querySelector<HTMLButtonElement>('[data-delete-session=s1]')!
  await act(async () => { del().click(); await tick() })
  expect(useConfirmStore.getState().request?.body).toContain('2 member')
  await act(async () => { useConfirmStore.getState().settle(null); await tick() })
  expect(api.deleteClassSession).not.toHaveBeenCalled()
  await act(async () => { del().click(); await tick() })
  await act(async () => { useConfirmStore.getState().settle(''); await tick() })
  expect(api.deleteClassSession).toHaveBeenCalledWith('s1')
  expect(t('gcDeleteConfirm')).toContain('mendatangnya ikut dihapus')
})

it('kelas: rapikan jadwal hanya menghapus kelompok yang dicentang', async () => {
  await mount('/gym/classes', '/gym/classes', <GymClassesPage />)
  const open = host.querySelector<HTMLButtonElement>('[data-class-cleanup]')!
  expect(open.textContent).toContain('237')
  await act(async () => { open.click(); await tick() })
  const boxes = [...document.querySelectorAll<HTMLInputElement>('input[type=checkbox]')]
  await act(async () => { boxes.at(-1)!.click(); await tick() })
  await submitLast()
  expect(api.cleanupClassSessions).toHaveBeenCalledWith({ cancelled: false, deleted_classes: true })
})

it('server lama tanpa alamat rapikan: tombolnya tidak tampil', async () => {
  vi.mocked(api.getClassCleanup).mockRejectedValueOnce(new Error('404'))
  await mount('/gym/classes', '/gym/classes', <GymClassesPage />)
  expect(host.querySelector('[data-class-cleanup]')).toBeNull()
})

it('tambah masa aktif: tanggal mulai hanya dikirim bila mundur', async () => {
  const { t } = await import('@/lib/i18n')
  await mount('/gym/members/c1', '/gym/members/:id', <GymMemberDetailPage />)
  const open = () => [...host.querySelectorAll('button')].find(b => b.textContent === t('gmAddDays'))!
  await act(async () => { open().click(); await tick() })
  await submitLast()
  expect(vi.mocked(api.addGymPeriod).mock.calls[0][1]).not.toHaveProperty('start_date')
  await act(async () => { open().click(); await tick() })
  await act(async () => { setValue(document.querySelector<HTMLInputElement>('input[type=date]')!, daysAgo(24)); await tick() })
  await submitLast()
  expect(vi.mocked(api.addGymPeriod).mock.calls[1][1]).toMatchObject({ access_id: 'a1', days: 30, start_date: daysAgo(24) })
})
