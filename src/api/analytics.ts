import api from '@/lib/axios'
import type { ApiResponse } from '@/types'
import type {
  AnalyticsInsights,
  PeakHour,
  ProductPerformance,
  RevenueTrend,
} from '@/types'

export const getInsights = () =>
  api.get<ApiResponse<AnalyticsInsights>>('/analytics/insights')

/**
 * Tanggal pilihan Laporan Penjualan (tanggal toko, keduanya inklusif). Tanpa
 * ini setiap laporan memakai jendela bawaannya: tren 7/30 hari, produk dan
 * jam ramai 30 hari terakhir.
 */
export type AnalyticsDateRange = { start_date: string; end_date: string }

export const getPeakHours = (range?: AnalyticsDateRange) =>
  api.get<ApiResponse<PeakHour[]>>('/analytics/peak-hours', { params: { ...range } })

export const getProductPerformance = (params?: { limit?: number } & Partial<AnalyticsDateRange>) =>
  api.get<ApiResponse<ProductPerformance[]>>('/analytics/product-performance', { params })

export const getRevenueTrend = (period: 'weekly' | 'monthly' = 'weekly', range?: AnalyticsDateRange) =>
  api.get<ApiResponse<RevenueTrend[]>>('/analytics/revenue', { params: { period, ...range } })
