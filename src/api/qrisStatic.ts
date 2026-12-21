import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

/** QRIS statis: dana masuk langsung ke rekening merchant, tanpa webhook.
 *  Aplikasi kasir Android membaca notifikasi bank lalu mengirimnya ke server;
 *  di sini pemilik memeriksa dan mencocokkan yang gagal otomatis. */
export type QrisNotifStatus = 'unmatched' | 'matched' | 'ambiguous' | 'duplicate' | 'ignored'

export interface QrisNotification {
  id: string
  outlet_id: string | null
  source_label: string
  source_package: string
  title: string
  body: string
  amount: number
  sender_name: string | null
  notified_at: string
  received_at: string
  status: QrisNotifStatus
  matched_payment_order_id: string | null
  matched_transaction_id: string | null
  note: string | null
  created_at: string
}

export interface PendingQrisBill {
  payment_order_id: string
  transaction_id: string | null
  bill_number: string
  outlet_id: string | null
  amount: number
  created_at: string
  expired_at: string
  expired: boolean
}

export const getQrisNotifications = (params: { outlet_id?: string; status?: string; limit?: number }) =>
  api.get<ApiResponse<QrisNotification[]>>('/qris-static/notifications', { params })

export const getPendingQrisBills = (params: { outlet_id?: string }) =>
  api.get<ApiResponse<PendingQrisBill[]>>('/qris-static/pending-bills', { params })

export const matchQrisNotification = (id: string, body: { transaction_id: string; force?: boolean; note?: string }) =>
  api.post<ApiResponse<null>>(`/qris-static/notifications/${id}/match`, body)
