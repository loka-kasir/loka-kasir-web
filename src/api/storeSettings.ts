import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

/** Pengaturan faktur & surat jalan per outlet — sama dengan layar Faktur di aplikasi. */
export interface InvoiceSettings {
  outlet_id: string
  show_logo: boolean | null
  logo_url: string | null
  logo_size: string
  header_text: string
  footer_text: string
  show_item_codes: boolean
  show_after_payment: boolean
  number_format: string
  payment_terms_days: number
  seller_tax_id: string
}

export type InvoiceSettingsInput = Omit<InvoiceSettings, 'outlet_id' | 'logo_url'>

export const getInvoiceSettings = (outletId: string) =>
  api.get<ApiResponse<InvoiceSettings>>(`/outlet/${outletId}/invoice-settings`).then(r => r.data.data as InvoiceSettings)

export const saveInvoiceSettings = (outletId: string, body: InvoiceSettingsInput) =>
  api.put<ApiResponse<InvoiceSettings>>(`/outlet/${outletId}/invoice-settings`, body).then(r => r.data.data as InvoiceSettings)

export const uploadInvoiceLogo = (outletId: string, imageBase64: string) =>
  api.put(`/outlet/${outletId}/invoice-logo`, { image: imageBase64 })

export const removeInvoiceLogo = (outletId: string) => api.delete(`/outlet/${outletId}/invoice-logo`)

export const copyInvoiceSettingsToAll = (outletId: string) => api.post(`/outlet/${outletId}/invoice-settings/copy-all`, {})

/** Absensi: radius lokasi (geofence) dan jam kerja toko. */
export interface AttendanceSettings {
  geofence_enabled: boolean
  radius_meters: number
  min_radius_meters: number
  max_radius_meters: number
  attendance_start_hour: number | null
  attendance_start_minute: number
  attendance_end_hour: number | null
  attendance_end_minute: number
  attendance_late_tolerance_minutes: number
  attendance_allowance_forfeit_on_late: boolean
  /** Bit ke-n = hari libur time.Weekday(n) (0 = Minggu). */
  attendance_off_days: number
  // Bawaannya mati. Server lama tidak mengirimnya — dianggap mati juga.
  attendance_auto_on_shift?: boolean
  max_tolerance_minutes: number
  outlets: { id: string; name: string; lat: number | null; lng: number | null; has_coordinate: boolean }[]
}

export interface AttendanceSettingsInput {
  geofence_enabled: boolean
  radius_meters: number
  outlet_id?: string
  lat?: number
  lng?: number
  attendance_start_hour?: number
  attendance_start_minute?: number
  attendance_end_hour?: number
  attendance_end_minute?: number
  attendance_late_tolerance_minutes?: number
  attendance_allowance_forfeit_on_late?: boolean
  attendance_off_days?: number
  attendance_auto_on_shift?: boolean
  attendance_clear_start?: boolean
  attendance_clear_end?: boolean
}

export const getAttendanceSettings = () =>
  api.get<ApiResponse<AttendanceSettings>>('/attendance/settings').then(r => r.data.data as AttendanceSettings)

export const saveAttendanceSettings = (body: AttendanceSettingsInput) =>
  api.put<ApiResponse<AttendanceSettings>>('/attendance/settings', body).then(r => r.data.data as AttendanceSettings)

/** Kanal ojol: harga jual per kanal = harga + markup, dibulatkan; komisi
 *  aplikator untuk laporan laba (`GET/PUT /sales-channel`). */
export interface ChannelSetting {
  channel: 'GOFOOD' | 'GRABFOOD' | 'SHOPEEFOOD' | string
  enabled: boolean
  markup_percent: number
  commission_percent: number
  round_to: number
  prices?: { product_id: string; product_variant_id: string | null; price: number }[]
}

export const getSalesChannels = () =>
  api.get<ApiResponse<ChannelSetting[]>>('/sales-channel').then(r => r.data.data ?? [])

export const saveSalesChannel = (body: Omit<ChannelSetting, 'prices'>) =>
  api.put<ApiResponse<ChannelSetting[]>>('/sales-channel', body).then(r => r.data.data ?? [])

/** Paket kredit: produk yang memberi N sesi layanan (salon, `/session-package`)
 *  atau N menit unit sewa (rental, `/rental/time-packages`). */
export interface CreditPackage {
  product_id: string
  name: string
  price: number | null
  amount: number
  target_id: string
  target_name: string
}

export type CreditKind = 'session' | 'time'

export async function getCreditPackages(kind: CreditKind): Promise<CreditPackage[]> {
  if (kind === 'session') {
    const r = await api.get<ApiResponse<{ product_id: string; name: string; price: number | null; sessions: number; service_product_id: string; service_name: string }[]>>('/session-package')
    return (r.data.data ?? []).map(p => ({ product_id: p.product_id, name: p.name, price: p.price, amount: p.sessions, target_id: p.service_product_id, target_name: p.service_name }))
  }
  const r = await api.get<ApiResponse<{ product_id: string; name: string; price: number | null; minutes: number; unit_product_id: string; unit_name: string }[]>>('/rental/time-packages')
  return (r.data.data ?? []).map(p => ({ product_id: p.product_id, name: p.name, price: p.price, amount: p.minutes, target_id: p.unit_product_id, target_name: p.unit_name }))
}

export const saveCreditPackage = (kind: CreditKind, productId: string, amount: number, targetId: string | null): Promise<unknown> =>
  kind === 'session'
    ? api.put(`/session-package/${productId}`, { sessions: amount, service_product_id: targetId })
    : api.put(`/rental/time-packages/${productId}`, { minutes: amount, unit_product_id: targetId })

/** Satuan jual tambahan per produk (dus = 12 pcs, harga & barcode sendiri). */
export interface SaleUnit {
  id?: string
  product_id?: string
  name: string
  conversion: number
  sell_price: number
  barcode: string | null
}

export const getSaleUnits = () =>
  api.get<ApiResponse<SaleUnit[]>>('/product-sale-unit').then(r => r.data.data ?? [])

export const replaceSaleUnits = (productId: string, units: SaleUnit[]) =>
  api.put(`/product-sale-unit/product/${productId}`, {
    units: units.map(u => ({ id: u.id, name: u.name.trim(), conversion: u.conversion, sell_price: u.sell_price, barcode: u.barcode?.trim() || null })),
  })

/** Saldo paket pelanggan: sesi layanan (salon) dan menit main/sewa (rental). */
export interface PackageBalance { product_id: string; product_name: string; amount: number }

export async function getPackageBalances(kind: CreditKind, customerId: string): Promise<PackageBalance[]> {
  if (kind === 'session') {
    const r = await api.get<ApiResponse<{ product_id: string; product_name: string; sessions: number }[]>>(`/session-package/customers/${customerId}`)
    return (r.data.data ?? []).map(b => ({ product_id: b.product_id, product_name: b.product_name, amount: b.sessions }))
  }
  const r = await api.get<ApiResponse<{ product_id: string; product_name: string; minutes: number }[]>>(`/rental/customers/${customerId}/time-balance`)
  return (r.data.data ?? []).map(b => ({ product_id: b.product_id, product_name: b.product_name, amount: b.minutes }))
}

/** Penyesuaian saldo (+ tambah, − kurangi) dengan catatan. */
export const adjustPackageBalance = (kind: CreditKind, customerId: string, productId: string, amount: number, note: string | null): Promise<unknown> =>
  kind === 'session'
    ? api.post(`/session-package/customers/${customerId}/adjust`, { product_id: productId, sessions: amount, note })
    : api.post(`/rental/customers/${customerId}/time-balance/adjust`, { product_id: productId, minutes: amount, note })
