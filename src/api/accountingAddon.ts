import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

/** Keadaan add-on Akuntansi — `GET /membership/accounting-addon` di service. */
export interface AccountingAddonState {
  /** Modul akuntansi boleh dipakai (trial, dibayar, atau masa gratis). */
  active: boolean
  /** Terbuka karena trial Loka, bukan karena add-on. */
  trial: boolean
  active_until: string | null
  /** 'paid' | 'grandfather' | 'demo' (akun demo, selalu terbuka) | '' (belum pernah). */
  source: string
  /** Pernah aktif lalu berakhir: data lama tetap bisa dibaca. */
  lapsed: boolean
}

export const ACCOUNTING_ADDON_PLAN = 'accounting'
export const ACCOUNTING_ADDON_YEARLY_PLAN = 'accounting-yearly'

export const getAccountingAddon = () =>
  api.get<ApiResponse<AccountingAddonState>>('/membership/accounting-addon')
