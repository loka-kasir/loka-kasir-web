import api from '@/lib/axios'
import type { ApiResponse, StockTransfer, StockMovement, OutletStock, StockEntryPayload, StockAdjustmentPayload } from '@/types'
import type { WeightUnit } from '@/lib/money'
import type { ProductCostBasis } from '@/lib/productCost'

// ─── StockTransfer ──────────────────────────────────────────────────────────

interface StockTransferListResponse {
  status: boolean
  message: string
  data: StockTransfer[]
  /** total -1 pada halaman yang diminta dengan `cursor`; next_cursor = keyset halaman berikutnya. */
  pagination: { page: number; limit: number; total: number; next_cursor?: string }
}

export const createStockTransfer = (data: {
  business_id: string
  from_outlet_id: string
  to_outlet_id: string
  product_id: string
  variant_id?: string | null
  quantity: number
  notes?: string | null
}) => api.post<ApiResponse<StockTransfer>>('/stock-transfer', data)

export const getStockTransfersByBusiness = (businessId: string, params?: Record<string, unknown>) =>
  api.get<StockTransferListResponse>(`/stock-transfer/business/${businessId}`, { params })

export const approveStockTransfer = (id: string) =>
  api.put<ApiResponse<StockTransfer>>(`/stock-transfer/${id}/approve`)

export const completeStockTransfer = (id: string) =>
  api.put<ApiResponse<StockTransfer>>(`/stock-transfer/${id}/complete`)

export const cancelStockTransfer = (id: string) =>
  api.put<ApiResponse<StockTransfer>>(`/stock-transfer/${id}/cancel`)

// ─── StockMovement ──────────────────────────────────────────────────────────

interface StockMovementListResponse {
  status: boolean
  message: string
  data: StockMovement[]
  /** total -1 pada halaman yang diminta dengan `cursor`; next_cursor = keyset halaman berikutnya. */
  pagination: { page: number; limit: number; total: number; next_cursor?: string }
}

export const getStockMovementsByBusiness = (businessId: string, params?: Record<string, unknown>) =>
  api.get<StockMovementListResponse>(`/stock-movement/business/${businessId}`, { params })

// ─── OutletStock ─────────────────────────────────────────────────────────────

// Mengembalikan SEMUA produk aktif (LEFT JOIN) — qty=0 jika belum pernah diisi.
export const getOutletStocksAll = (outletId: string) =>
  api.get<ApiResponse<OutletStock[]>>('/outlet-stock/all', { params: { outlet_id: outletId } })

// Stok satu produk di satu outlet — dipakai form Edit Produk untuk
// menampilkan angka berjalan agar pengguna tidak mengosongkan rak secara
// tidak sengaja.
export const getOutletStockOne = (outletId: string, productId: string) =>
  api.get<ApiResponse<OutletStock>>('/outlet-stock/one', { params: { outlet_id: outletId, product_id: productId } })

export const exportStockReport = (outletId: string) =>
  api.get<Blob>('/inventory/stock-export', {
    params: { outlet_id: outletId },
    responseType: 'blob',
  })

// Batas stok menipis satu produk atau satu varian di satu outlet. Jumlah
// stoknya tidak disentuh.
export const setMinStock = (data: {
  outlet_id: string
  product_id: string
  variant_id?: string | null
  min_stock: number
}) => api.put<ApiResponse<unknown>>('/outlet-stock/min-stock', data)

// Stok Masuk (IN) — menambah quantity ke outlet_stock + catat mutasi.
/**
 * Stok masuk. `unit_cost` opsional = harga beli per satuan harga modal (per kg
 * untuk produk timbangan); diisi, server menghitung ulang harga modal jadi
 * rata-rata tertimbang stok lama dan barang ini. Hanya pemegang inventory.edit.
 */
export const addStock = (data: StockEntryPayload & { unit_cost?: number }) =>
  api.post<ApiResponse<OutletStock>>('/outlet-stock/entry', data)

/** Harga modal + total stok semua outlet, untuk pratinjau rata-rata harga modal. */
export const getCostBasis = (productId: string, variantId?: string | null) =>
  api.get<ApiResponse<ProductCostBasis>>('/outlet-stock/cost', {
    params: { product_id: productId, ...(variantId ? { variant_id: variantId } : {}) },
  })

// Penyesuaian stok — set quantity ke nilai fisik aktual + catat mutasi ADJUSTMENT.
export const adjustStock = (data: StockAdjustmentPayload) =>
  api.post<ApiResponse<OutletStock>>('/outlet-stock/adjust', data)

// NOTE: IsAvailable lives on Product (global across all outlets).
// This toggles availability business-wide, not per-outlet.
export const updateProductAvailability = (productId: string, isAvailable: boolean) =>
  api.put(`/product/${productId}/available`, { is_available: isAvailable })


// ─── Laporan penyusutan stok ─────────────────────────────────────────────────

export interface StockShrinkageRow {
  product_id: string
  product_name: string
  sku: string
  outlet_id: string | null
  outlet_name: string
  /** Selalu positif. Untuk barang terukur satuannya GRAM, bukan potong. */
  shrink_qty: number
  /** Baca shrink_qty & gain_qty sebagai gram, lalu cetak sebagai kilogram. */
  is_weight_based: boolean
  /** Satuan jual produknya saat ini (kg/ons/gram) — hanya untuk tampilan. */
  weight_unit?: WeightUnit
  shrink_value: number
  adjustment_count: number
  gain_qty: number
  /** '-' bila seluruh penyesuaiannya tercatat tanpa pelaku. */
  actors: string
  last_shrink_at: string | null
}

export interface StockShrinkageReport {
  from: string
  to: string
  rows: StockShrinkageRow[]
  /** Sudah dalam SATUAN JUAL — barang terukur dihitung sebagai kilogram. */
  total_shrink_qty: number
  total_shrink_value: number
  /** Penyesuaian negatif yang tercatat tanpa pelaku pada rentang ini. */
  unattributed_count: number
}

/**
 * Penyusutan stok per produk.
 *
 * Rentang bawaan server 90 hari (bukan 30 seperti laporan selisih kas): opname
 * stok jauh lebih jarang daripada tutup shift.
 */
export const getStockShrinkageReport = (params?: { from?: string; to?: string; outlet_id?: string }) =>
  api.get<ApiResponse<StockShrinkageReport>>('/stock-movement/shrinkage', { params })
