import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MemberCardPoolModal from './MemberCardPoolModal'
import {
  MAX_MEMBER_CARD_BATCH_COUNT,
  renderMemberCardItemsInChunks,
} from './memberCardPrint'
import {
  createMemberCardBatch,
  getMemberCardDesign,
  listAllMemberCards,
  type MemberCardPoolItem,
} from '@/api/memberCards'
import { getOutletConfig } from '@/api/outlets'
import { setActiveLocale } from '@/lib/i18n'

vi.mock('@/api/memberCards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/memberCards')>()
  return {
    ...actual,
    listAllMemberCards: vi.fn(),
    createMemberCardBatch: vi.fn(),
    getMemberCardDesign: vi.fn(),
    saveMemberCardDesign: vi.fn(),
  }
})
vi.mock('@/api/outlets', () => ({ getOutletConfig: vi.fn() }))
vi.mock('@/store/authStore', () => ({
  useAuthStore: () => ({
    user: {
      business: { business_name: 'Toko Putri Jaya', business_vertical: { code: 'RITEL' } },
    },
  }),
}))
vi.mock('@/store/outletStore', () => ({
  useOutletStore: () => ({ selected: { id: 'outlet-1', address: 'Jl. Merdeka 1' } }),
}))
vi.mock('@/hooks/usePermissions', () => ({
  PERMS: { CUSTOMER_MANAGE: 'customer.manage' },
  usePermissions: () => ({ can: () => true }),
}))
vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn(async (text: string) => `data:image/png;base64,${btoa(text)}`),
  },
}))
vi.mock('jsbarcode', () => ({
  default: vi.fn(),
}))

let host: HTMLDivElement
let root: Root
let client: QueryClient

beforeEach(() => {
  localStorage.clear()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  setActiveLocale('id')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.mocked(getOutletConfig).mockResolvedValue({ data: { data: {} } } as never)
  vi.mocked(getMemberCardDesign).mockResolvedValue({ data: { data: { saved: false } } } as never)
  vi.mocked(listAllMemberCards).mockResolvedValue({
    data: {
      data: {
        items: [],
        summary: { total: 0, available: 0, assigned: 0, blocked: 0, next_serial: 1 },
        batches: [],
        total_items: 0,
        page: 1,
        limit: 200,
      },
    },
  } as never)
  vi.mocked(createMemberCardBatch).mockResolvedValue({
    data: { data: { items: [], count: 1000 } },
  } as never)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  client.clear()
  vi.clearAllMocks()
})

async function renderModal() {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemberCardPoolModal open onClose={() => {}} />
      </QueryClientProvider>,
    )
    await new Promise((r) => setTimeout(r, 30))
  })
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  setter.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('MemberCardPoolModal 1000-card batch', () => {
  it('menerima batas 1–1000 dan menolak 1001 serta menyediakan chip cepat 500 & 1000', async () => {
    expect(MAX_MEMBER_CARD_BATCH_COUNT).toBe(1000)
    await renderModal()

    const numInput = host.querySelector<HTMLInputElement>('input[type="number"]')!
    expect(numInput.getAttribute('max')).toBe('1000')

    const chip1000 = Array.from(host.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '1000',
    )
    expect(chip1000).toBeTruthy()
    await act(async () => {
      chip1000!.click()
      await new Promise((r) => setTimeout(r, 20))
    })

    const submitBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Buat 1000 Kartu'),
    )!
    expect(submitBtn.disabled).toBe(false)
    await act(async () => {
      submitBtn.click()
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(createMemberCardBatch).toHaveBeenCalledWith({
      count: 1000,
      batch_label: undefined,
    })

    await act(async () => {
      setInputValue(numInput, '1001')
      await new Promise((r) => setTimeout(r, 20))
    })
    const invalidBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Buat Kartu',
    )!
    expect(invalidBtn.disabled).toBe(true)
  })

  it('merender 1000 kartu secara bertahap per chunk dengan yield agar UI tidak hang', async () => {
    const cards: MemberCardPoolItem[] = Array.from({ length: 1000 }, (_, i) => ({
      id: `id-${i}`,
      serial_no: i + 1,
      serial_label: `#${String(i + 1).padStart(3, '0')}`,
      card_code: `AB23CD${String((i % 90) + 10).padStart(2, '0')}`,
      qr_payload: `LKM:AB23CD${String((i % 90) + 10).padStart(2, '0')}`,
      status: 'available',
      created_at: '2026-12-03T00:00:00Z',
    }))

    let yields = 0
    const progressCalls: Array<[number, number]> = []
    const htmlList = await renderMemberCardItemsInChunks({
      cards,
      storeName: 'Toko Putri Jaya',
      logoHtml: '',
      title: 'KARTU MEMBER',
      tagline: 'Scan di kasir',
      storeInfo: 'Jl. Merdeka 1',
      template: 'classic',
      codeStyle: 'both',
      chunkSize: 200,
      yieldToMain: async () => {
        yields++
      },
      onProgress: (done, total) => progressCalls.push([done, total]),
    })

    expect(htmlList).toHaveLength(1000)
    expect(yields).toBe(4) // 1000 / 200 = 5 chunk -> 4 yield di sela-sela chunk
    expect(progressCalls).toEqual([
      [200, 1000],
      [400, 1000],
      [600, 1000],
      [800, 1000],
      [1000, 1000],
    ])
  })
})
