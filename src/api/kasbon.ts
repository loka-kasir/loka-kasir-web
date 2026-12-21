import api from '@/lib/axios'

interface KasbonListResponse {
  status: boolean
  message: string
  data: {
    results: import('@/types').Transaction[]
    total: number
    page: number
    limit: number
  }
}

export const getKasbonList = (params?: Record<string, unknown>) =>
  api.get<KasbonListResponse>('/transaction/kasbon', { params })

/** Kasbon belum lunas dijumlah per pelanggan pada satu periode — padanan
 *  layar "Rekap Kasbon" di aplikasi kasir. customer_id null = tanpa pelanggan. */
export interface KasbonCustomerTotal {
  customer_id: string | null
  name: string
  phone: string | null
  count: number
  bill_total: number
  paid_total: number
  outstanding: number
  first_at: string
  last_at: string
  kasbon_limit: number | null
  due_day: number | null
  due_amount: number
  last_due_date: string | null
}

export interface KasbonCustomerRecap {
  customers: KasbonCustomerTotal[]
  outstanding_total: number
  outstanding_count: number
}

export const getKasbonByCustomer = (params: { start_date?: string; end_date?: string; outlet_id?: string; search?: string }) =>
  api.get<{ status: boolean; data: KasbonCustomerRecap }>('/transaction/kasbon/customers', { params })
