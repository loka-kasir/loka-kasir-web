import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

/** Penawaran harga (dibuat dari keranjang kasir di aplikasi). Konversi jadi
 *  nota tetap dari kasir; di web: lihat, ubah penerima, batalkan. */
export interface QuotationItem {
  name: string
  quantity: number
  sell_price: number
}

export interface Quotation {
  id: string
  number: string
  customer_name: string | null
  recipient_name: string
  recipient_address: string
  recipient_phone: string
  valid_until: string
  notes: string | null
  status: 'OPEN' | 'CONVERTED' | 'CANCELED' | string
  transaction_bill_number: string | null
  final_price: number
  item_count: number
  items?: QuotationItem[]
  created_by_name: string | null
  created_at: string
}

export const getQuotations = (params: { status?: string; search?: string; page?: number; limit?: number }) =>
  api.get<ApiResponse<{ items: Quotation[]; total: number }>>('/quotation', { params }).then(r => r.data.data!)

export const getQuotation = (id: string) => api.get<ApiResponse<Quotation>>(`/quotation/${id}`).then(r => r.data.data!)

export const updateQuotation = (id: string, body: { recipient_name: string; recipient_address: string; recipient_phone: string; valid_until: string; notes: string | null }) =>
  api.put<ApiResponse<Quotation>>(`/quotation/${id}`, body).then(r => r.data.data!)

export const cancelQuotation = (id: string) => api.put<ApiResponse<Quotation>>(`/quotation/${id}/cancel`, {}).then(r => r.data.data!)
