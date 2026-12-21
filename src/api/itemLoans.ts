import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

/** Peminjaman Barang — padanan layar "Peminjaman Barang" di aplikasi kasir. */

export type ItemLoanStatus = 'OPEN' | 'RETURNED'

export interface ItemLoanLine {
  id: string
  product_id: string | null
  variant_id: string | null
  name: string
  variant_name: string
  unit_name: string
  quantity: number
  returned_quantity: number
  stock_tracked: boolean
  returned_at: string | null
}

export interface ItemLoan {
  id: string
  business_id: string
  outlet_id: string | null
  outlet_name: string
  number: string
  customer_id: string | null
  customer_name: string
  customer_phone: string
  notes: string
  status: ItemLoanStatus
  created_by_name: string
  created_at: string
  returned_at: string | null
  total_quantity: number
  outstanding_quantity: number
  lines: ItemLoanLine[]
}

export interface ItemLoanCreateInput {
  outlet_id?: string
  customer_id?: string
  customer_name?: string
  customer_phone?: string
  notes?: string
  items: { product_id: string; variant_id?: string | null; quantity: number }[]
}

export interface ItemLoanListParams {
  status?: ItemLoanStatus | ''
  search?: string
  outlet_id?: string
  page?: number
  limit?: number
}

export const getItemLoans = (params: ItemLoanListParams) =>
  api.get<ApiResponse<{ items: ItemLoan[]; total: number }>>('/item-loan', { params })

export const getItemLoan = (id: string) =>
  api.get<ApiResponse<ItemLoan>>(`/item-loan/${id}`)

export const createItemLoan = (input: ItemLoanCreateInput) =>
  api.post<ApiResponse<ItemLoan>>('/item-loan', input)

/** `all: true` mengembalikan semua sisa; atau sebutkan jumlah per baris. */
export const returnItemLoan = (id: string, input: { all?: boolean; lines?: { line_id: string; quantity: number }[] }) =>
  api.put<ApiResponse<ItemLoan>>(`/item-loan/${id}/return`, input)
