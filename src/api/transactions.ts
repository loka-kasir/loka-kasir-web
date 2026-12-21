import api from '@/lib/axios'
import type { ApiResponse, ProfitSummary, SoldProduct, Transaction } from '@/types'

/** Omzet lunas satu metode bayar (CASH, TRANSFER, QRIS, metode buatan pemilik). */
export interface HistoryMethodTotal {
  code: string
  name: string
  transaction_count: number
  total: number
}

/**
 * Ringkasan Riwayat dari server untuk SELURUH nota yang lolos saringan
 * tanggal, outlet, metode bayar, dan pencarian — bukan sepuluh baris di layar.
 * Saringan status tidak berlaku. Omzet dikosongkan server bila pemilik
 * menyembunyikannya dari karyawan (`paid_by_method` ikut kosong).
 */
export interface TransactionHistorySummary {
  transaction_count: number
  paid_count: number
  paid_total: number
  unpaid_count: number
  unpaid_amount: number
  void_count: number
  gross_profit?: number
  paid_by_method?: HistoryMethodTotal[] | null
}

interface TransactionListResponse {
  status: boolean
  message: string
  data: {
    limit: number
    page: number
    results: Transaction[]
    total: number
    totalPages: number
    /** Ringkasan seluruh nota yang lolos saringan; hanya di halaman 1. */
    summary?: TransactionHistorySummary
  }
  pagination: {
    page: number
    limit: number
    /** -1 pada halaman yang diminta dengan `cursor` (COUNT tidak dihitung ulang). */
    total: number
    /** Kirim balik sebagai `cursor` untuk halaman berikutnya (keyset). */
    next_cursor?: string
    order_by: string
    sort_by: string
  }
}

export const getTransactions = (params?: Record<string, unknown>) =>
  api.get<TransactionListResponse>('/transaction', { params })

export const getTransactionById = (id: string) =>
  api.get<ApiResponse<Transaction>>(`/transaction/${id}`)

/** Agregasi produk terjual (qty + nominal) untuk rentang tanggal & outlet. */
export const getSoldProducts = (params?: Record<string, unknown>) =>
  api.get<ApiResponse<SoldProduct[]>>('/transaction/sold-products', { params })

/**
 * Refund satu transaksi.
 *
 * Badannya memakai kunci `reason`, bukan `refund_reason`.
 * TransactionRefundRequest di server hanya mengenal `reason`, sehingga
 * `refund_reason` diterima dengan status 200 lalu DIBUANG diam-diam — di
 * produksi 17 dari 29 refund tersimpan tanpa alasan sama sekali, dan alasan
 * itulah yang pertama dicari saat sebuah refund dipertanyakan.
 *
 * Server juga akan menolak refund (403) bila outletnya menyalakan
 * "wajib PIN untuk void" dan tidak ada otorisasi supervisor yang menyertai.
 */
export const refundTransaction = (id: string, reason: string) =>
  api.put<ApiResponse<Transaction>>(`/transaction/refund/${id}`, { reason })

/** Sama seperti [refundTransaction]: kuncinya `reason`, bukan `canceled_reason`. */
export const cancelTransaction = (id: string, reason: string) =>
  api.put<ApiResponse<Transaction>>(`/transaction/canceled/${id}`, { reason })

/**
 * Menghapus transaksi PERMANEN — tidak ada pembatalan, tidak ada tong sampah.
 *
 * Berbeda dari refund dan pembatalan, stok, rekap shift, dan poin loyalti TIDAK
 * ikut dibalik: yang ingin mengembalikan barang dan uang memakai refund.
 */
export const deleteTransaction = (id: string, reason?: string) =>
  api.delete<ApiResponse<null>>(`/transaction/${id}`, { data: { reason: reason ?? '' } })

/**
 * Menghapus beberapa transaksi PERMANEN dalam satu permintaan.
 *
 * Server mengerjakannya utuh-atau-batal: satu nota yang gagal membatalkan
 * seluruh permintaan, jadi rekap tidak pernah berubah separuh. Maksimal 100 id.
 */
export const bulkDeleteTransactions = (ids: string[], reason?: string) =>
  api.delete<ApiResponse<{ deleted: number }>>('/transaction/bulk', { data: { ids, reason: reason ?? '' } })

/** Laba kotor untuk seluruh transaksi yang lolos filter — bukan hanya halaman ini. */
export interface PaymentMethodTotal {
  code: string
  name: string
  /** Jumlah nota; satu nota kasbon bisa dicicil beberapa kali. */
  transaction_count: number
  payment_count: number
  total: number
}

export interface PaymentMethodReport {
  total: number
  methods: PaymentMethodTotal[]
  daily: { date: string; code: string; transaction_count: number; total: number }[]
}

/**
 * Uang masuk QRIS & transfer per metode dan per hari. `payment_method` berisi
 * kode dipisah koma; kosong = QRIS dan transfer. Tunai tidak dilaporkan di
 * sini — uang laci ada di laporan per shift.
 */
export const getPaymentMethodReport = (params?: Record<string, unknown>) =>
  api.get<ApiResponse<PaymentMethodReport>>('/transaction/payment-report', { params })

export const getProfitSummary = (params?: Record<string, unknown>) =>
  api.get<ApiResponse<ProfitSummary>>('/transaction/profit-summary', { params })

/** Pesanan QR Scan-to-Order yang menunggu konfirmasi kasir (outlet aktif via header X-Outlet-Id). */
export const getPendingSelfOrders = () =>
  api.get<ApiResponse<Transaction[]>>('/transaction/self-orders/pending')

/** Ubah status fulfillment pesanan (mis. terima self-order: pending → confirmed). */
export const updateOrderStatus = (id: string, fulfillment_status: string, changed_by?: string) =>
  api.put<ApiResponse<Transaction>>(`/transaction/order-status/${id}`, { fulfillment_status, changed_by })

/**
 * Status nota pre-order: READY (barang datang) atau PICKED_UP (diserahkan —
 * server memotong stoknya dan menolak bila tagihan belum lunas).
 */
export const updatePreOrderStatus = (id: string, status: 'WAITING' | 'READY' | 'PICKED_UP') =>
  api.put<ApiResponse<Transaction>>(`/transaction/${id}/pre-order-status`, { status })

/** Pesanan terbuka (belum dibayar) per outlet — padanan layar Pesanan Terbuka aplikasi. */
export const getOpenOrders = (outletId?: string) =>
  api.get<ApiResponse<{ results: Transaction[]; total: number }>>('/transaction/open-orders', { params: { outlet_id: outletId, limit: 200 } })
    .then(r => r.data.data?.results ?? [])
