import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

/** Timer sewa (meja biliar, PS, lapangan per jam) — sama dengan layar Timer di aplikasi. */
export interface TimerSession {
  id: string
  product: { id: string; name: string }
  label: string | null
  table_number: string | null
  status: string
  paused_at: string | null
  mode: string
  planned_minutes: number
  started_at: string
  ended_at: string | null
  elapsed_minutes: number
  remaining_minutes: number | null
  overtime_minutes: number
  amount: number
  amount_due: number
  transaction_id: string | null
}

export const getOpenTimers = (outletId?: string) =>
  api.get<ApiResponse<TimerSession[]>>('/timer-session', { params: outletId ? { outlet_id: outletId } : undefined }).then(r => r.data.data ?? [])

export const getTimerHistory = (params: { outlet_id?: string; start_date: string; end_date: string; page?: number; limit?: number }) =>
  api.get<ApiResponse<TimerSession[]>>('/timer-session/history', { params }).then(r => r.data.data ?? [])

export const pauseTimer = (id: string) => api.put(`/timer-session/${id}/pause`, {})
export const resumeTimer = (id: string) => api.put(`/timer-session/${id}/resume`, {})
export const stopTimer = (id: string) => api.put(`/timer-session/${id}/stop`, {})
