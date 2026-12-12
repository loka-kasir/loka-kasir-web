import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { getRentalBoard, type PublicRentalBoard } from '@/api/public'
import { setActiveLocale, t } from '@/lib/i18n'
import RentalBoardPage from './RentalBoardPage'

vi.mock('@/api/public', () => ({ getRentalBoard: vi.fn() }))

let host: HTMLDivElement, root: Root, client: QueryClient
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  setActiveLocale('id')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  client.clear()
  vi.clearAllMocks()
})

const board = (units: PublicRentalBoard['units']): PublicRentalBoard => ({
  business_name: 'Arena PS',
  business_logo: null,
  outlet_name: 'Utama',
  server_time: new Date().toISOString(),
  available: units.filter((u) => u.status === 'available').length,
  units,
})

async function render(data: PublicRentalBoard | Error) {
  if (data instanceof Error) vi.mocked(getRentalBoard).mockRejectedValue(data)
  else vi.mocked(getRentalBoard).mockResolvedValue({ data: { data } } as never)
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/unit/board-token']}>
        <QueryClientProvider client={client}>
          <Routes><Route path="/unit/:token" element={<RentalBoardPage />} /></Routes>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await new Promise((r) => setTimeout(r, 30))
  })
  await act(async () => { await new Promise((r) => setTimeout(r, 30)) })
}

it('shows free units and the remaining time of busy ones', async () => {
  const endsAt = new Date(Date.now() + 25 * 60_000).toISOString()
  await render(board([
    { name: 'ps 1', product: 'PS 5', status: 'available', ends_at: null, started_at: null },
    { name: 'ps 2', product: 'PS 4', status: 'in_use', ends_at: endsAt, started_at: null },
    { name: 'ps 3', product: null, status: 'finishing', ends_at: null, started_at: null },
  ]))
  expect(getRentalBoard).toHaveBeenCalledWith('board-token')
  expect(host.textContent).toContain(t('ubSummary', { free: 1, units: 3 }))
  expect(host.textContent).toContain(t('ubAvailable'))
  expect(host.textContent).toContain(t('ubInUse'))
  expect(host.textContent).toMatch(/Sisa ± 2[4-6] mnt/)
  expect(host.textContent).toContain('PS 5')
  expect(host.textContent).toContain(t('ubFinishing'))
  // Hanya untuk dilihat: tidak ada tautan memulai sewa dari papan.
  expect(host.querySelector('a:not([href*="lokakasir.id"])')).toBeNull()
})

it('tells the visitor when every unit is busy', async () => {
  await render(board([
    { name: 'meja 1', product: null, status: 'in_use', ends_at: null, started_at: new Date().toISOString() },
  ]))
  expect(host.textContent).toContain(t('ubAllBusy'))
  expect(host.textContent).toContain(t('ubSince', { time: '' }).replace(/\s+$/, ''))
})

it('explains an invalid or replaced QR', async () => {
  await render(new Error('404'))
  expect(host.textContent).toContain(t('ubInvalid'))
})
