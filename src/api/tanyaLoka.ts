import api from '@/lib/axios'
import { activeLocale } from '@/lib/i18n'
import { useOutletStore } from '@/store/outletStore'

export type TanyaLokaTurn = { role: 'user' | 'assistant'; content: string }

/** Jatah pertanyaan AI pengguna ini bulan ini. */
export type TanyaLokaQuota = { limit: number; remaining: number; resets_at: string }

/**
 * Tanya Loka AI tidak menjawab. [quota] terisi bila jatah bulanan habis
 * (429 `TANYA_LOKA_QUOTA`); 429 tanpa jatah = batas per jam usaha.
 */
export class TanyaLokaError extends Error {
  readonly status: number
  readonly quota?: TanyaLokaQuota

  constructor(status: number, quota?: TanyaLokaQuota) {
    super(`Tanya Loka ${status}`)
    this.status = status
    this.quota = quota
  }
}

export async function getTanyaLokaQuota() {
  const { data } = await api.get<{ data: TanyaLokaQuota }>('/tanya-loka/quota')
  return data.data
}

/**
 * POST /tanya-loka — jawaban dialirkan sepotong-sepotong ke [onText]. Lewat
 * fetch, bukan axios: axios di peramban tidak bisa membaca respons bertahap.
 */
export async function askTanyaLoka(
  messages: TanyaLokaTurn[],
  onText: (text: string) => void,
  signal?: AbortSignal,
  onRemaining?: (remaining: number) => void,
) {
  const outlet = useOutletStore.getState().selected
  const token = localStorage.getItem('token')
  const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/tanya-loka`, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': activeLocale(),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(outlet?.id && { 'X-Outlet-Id': outlet.id }),
    },
    body: JSON.stringify({ messages, locale: activeLocale(), outlet_id: outlet?.id, outlet_name: outlet?.name ?? '' }),
  })
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null) as { error?: { code?: string }; data?: TanyaLokaQuota } | null
    throw new TanyaLokaError(res.status, body?.error?.code === 'TANYA_LOKA_QUOTA' ? body.data : undefined)
  }
  const remaining = res.headers.get('X-Tanya-Loka-Remaining')
  if (remaining !== null) onRemaining?.(Number(remaining))
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    text += value
    onText(text)
  }
  return text
}
