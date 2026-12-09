import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

/** Pesanan dapur (KDS) — sama dengan layar Pesanan Dapur di aplikasi. */
export type KitchenStatus = 'WAITING' | 'PREPARING' | 'READY' | 'SERVED'

export interface KitchenItem {
  id: string
  name: string
  quantity: number
  kitchen_status: KitchenStatus
  note: string | null
  round?: number
}

export interface KitchenOrder {
  transaction_id: string
  bill_number: string
  created_at: string
  queue_number?: string | null
  notes?: string | null
  table?: { number: string } | null
  customer?: { name: string } | null
  order_type?: { id: number; name: string } | null
  items: KitchenItem[]
}

export const getKitchenOrders = (outletId?: string) =>
  api.get<ApiResponse<KitchenOrder[]>>('/transaction/kitchen', { params: outletId ? { outlet_id: outletId } : undefined })
    .then(r => r.data.data ?? [])

export const setKitchenItemStatus = (itemId: string, status: KitchenStatus) =>
  api.put(`/transaction/item-kitchen/${itemId}`, { kitchen_status: status })

export const bulkKitchenStatus = (transactionId: string, from: KitchenStatus[], to: KitchenStatus) =>
  api.put(`/transaction/${transactionId}/kitchen-bulk`, { from, to })

export const markServed = (transactionId: string) => api.put(`/transaction/${transactionId}/served`, {})
