import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import InsightCards, { GrowthBadge } from '@/components/reports/InsightCards'
import RevenueTrendChart from '@/components/reports/RevenueTrendChart'
import PeakHoursChart from '@/components/reports/PeakHoursChart'
import ReportDateRange from '@/components/reports/ReportDateRange'
import { getRevenueTrend, getProductPerformance, getPeakHours, getInsights, type AnalyticsDateRange } from '@/api/analytics'
import { useOutletStore } from '@/store/outletStore'
import { useAuthStore } from '@/store/authStore'
import { cn, formatCurrency } from '@/lib/utils'
import type { ProductPerformance, RevenueTrend } from '@/types'
import { formatNumber, formatStockQuantity } from '@/lib/money'
import { businessTodayISO, isReportDate, offsetReportDate, type ReportRange } from '@/lib/reportRange'
import { activeLocale, t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

/**
 * Banyaknya yang terjual, dalam satuan yang dipakai menjualnya.
 *
 * Barang terukur menyimpan kuantitasnya dalam gram, jadi 5,8 kg beras tersimpan
 * sebagai 5800 — menuliskannya "5.800 pcs" membuat daftar produk terlaris tidak
 * bisa dibaca sama sekali.
 */
function soldLabel(qty: number, isWeightBased: boolean, weightUnit?: string | null, unitName?: string | null): string {
  if (isWeightBased) return formatStockQuantity(qty, true, null, weightUnit)
  // Sewa lapangan per jam terbaca "2 jam", bukan "2 pcs".
  const unit = unitName?.trim()
  return unit ? `${formatNumber(qty)} ${unit}` : t('unitPcs', { count: qty })
}

type PeriodMode = 'weekly' | 'monthly' | 'custom'

const PERIOD_LABEL: Record<PeriodMode, MessageKey> = {
  weekly: 'reportPeriod7',
  monthly: 'reportPeriod30',
  custom: 'reportPeriodCustom',
}

function formatReportDate(date: string): string {
  return new Intl.DateTimeFormat(activeLocale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date))
}

function rangeLabel({ from, to }: ReportRange): string {
  return from === to ? formatReportDate(from) : `${formatReportDate(from)} – ${formatReportDate(to)}`
}

/**
 * Server hanya mengirim hari yang ada penjualannya. Untuk tanggal pilihan,
 * hari kosong diisi nol supaya sumbu waktunya utuh dan hari sepi terlihat.
 */
function fillTrendDays(rows: RevenueTrend[], { from, to }: ReportRange): RevenueTrend[] {
  const byDate = new Map(rows.map(r => [r.date, r]))
  const out: RevenueTrend[] = []
  for (let d = from; d <= to && out.length < 400; d = offsetReportDate(d, 1)) {
    out.push(byDate.get(d) ?? { date: d, revenue: 0, orders: 0 })
  }
  return out
}

export default function ReportsPage() {
  const { selected: selectedOutlet } = useOutletStore()
  const timezone = useAuthStore(state => state.user?.business?.timezone)
  const [mode, setMode] = useState<PeriodMode>('weekly')
  // Bawaan "Pilih tanggal" adalah kemarin — pertanyaan yang paling sering
  // ("berapa penjualan kemarin?").
  const today = businessTodayISO(timezone)
  const [range, setRange] = useState<ReportRange>(() => {
    const yesterday = offsetReportDate(today, -1)
    return { from: yesterday, to: yesterday }
  })
  const validRange = isReportDate(range.from) && isReportDate(range.to) && range.from <= range.to
  const custom = mode === 'custom'
  const dates: AnalyticsDateRange | undefined = custom && validRange ? { start_date: range.from, end_date: range.to } : undefined
  // Outlet aktif dikirim lewat header X-Outlet-Id, jadi harus ikut queryKey —
  // tanpanya, ganti outlet tetap menampilkan cache outlet sebelumnya.
  const outletId = selectedOutlet?.id
  const trendPeriod = mode === 'monthly' ? 'monthly' : 'weekly'
  const queryEnabled = !custom || validRange

  const { data: trendData, isLoading: trendLoading } = useQuery({
    queryKey: ['revenue-trend', trendPeriod, dates, outletId],
    queryFn: () => getRevenueTrend(trendPeriod, dates),
    enabled: queryEnabled,
  })

  // Produk dan jam ramai: 30 hari terakhir, atau tanggal pilihan.
  const { data: productData, isLoading: productLoading } = useQuery({
    queryKey: ['product-performance', dates, outletId],
    queryFn: () => getProductPerformance({ limit: 10, ...dates }),
    enabled: queryEnabled,
  })

  const { data: peakData, isLoading: peakLoading } = useQuery({
    queryKey: ['peak-hours', dates, outletId],
    queryFn: () => getPeakHours(dates),
    enabled: queryEnabled,
  })

  const { data: insightsData } = useQuery({
    queryKey: ['insights', outletId],
    queryFn: () => getInsights(),
  })

  const rawTrends = trendData?.data?.data ?? []
  const trends    = dates ? fillTrendDays(rawTrends, range) : rawTrends
  const pickedLabel = validRange ? rangeLabel(range) : ''
  const trendLabel = custom ? pickedLabel : t('reportLastDays', { days: mode === 'monthly' ? 30 : 7 })
  const last30Label = custom ? pickedLabel : t('reportLastDays', { days: 30 })
  const products  = productData?.data?.data ?? []
  const peakHours = peakData?.data?.data ?? []
  const insights  = insightsData?.data?.data?.insights ?? []

  const productColumns = [
    {
      key: 'product_name',
      label: t('labelProduct'),
      render: (row: ProductPerformance) => (
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-foreground">{row.product_name}</p>
          {row.is_slow_moving && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-red-50 dark:bg-red-500/10 text-red-500 dark:text-red-400 rounded-full">
              {t('badgeSlowMoving')}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'total_sold',
      label: t('labelSold'),
      render: (row: ProductPerformance) => (
        <span className="text-sm text-foreground">{soldLabel(row.total_sold, row.is_weight_based, row.weight_unit, row.unit_name)}</span>
      ),
    },
    {
      key: 'total_revenue',
      label: t('labelRevenue'),
      render: (row: ProductPerformance) => (
        <span className="text-sm font-semibold text-foreground">{formatCurrency(row.total_revenue)}</span>
      ),
    },
    {
      key: 'growth',
      label: t('labelTrend'),
      render: (row: ProductPerformance) => <GrowthBadge pct={row.growth_percentage} />,
    },
  ]

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header
        title={t('navSalesReports')}
        subtitle={selectedOutlet ? t('reportSubtitleOutlet', { outlet: selectedOutlet.name }) : t('reportPageSubtitle')}
      />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-6">

        <InsightCards insights={insights} />
        {custom && insights.length > 0 && (
          <p className="-mt-3 text-xs text-muted-foreground">{t('reportInsightsLatestHint')}</p>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex gap-1 p-1 bg-muted rounded-xl" role="group" aria-label={t('reportRevenueTrend')}>
            {(['weekly', 'monthly', 'custom'] as const).map(p => (
              <button
                key={p}
                type="button"
                onClick={() => setMode(p)}
                aria-pressed={mode === p}
                className={cn(
                  'px-3 py-1.5 text-xs font-semibold rounded-lg transition',
                  mode === p ? 'bg-card text-blue-600 dark:text-blue-400 shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t(PERIOD_LABEL[p])}
              </button>
            ))}
          </div>
          {custom && <ReportDateRange from={range.from} to={range.to} maxDate={today} onChange={setRange} />}
        </div>

        <RevenueTrendChart trends={trends} loading={trendLoading && queryEnabled} periodLabel={trendLabel} />

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="bg-card rounded-2xl border border-border">
            <div className="px-5 py-4 border-b border-border">
              <p className="text-sm font-semibold text-foreground">{t('reportProductPerformance')}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{[t('reportTopTen'), last30Label].filter(Boolean).join(' · ')}</p>
            </div>
            <DataTable
              columns={productColumns as never[]}
              data={products as never[]}
              loading={productLoading && queryEnabled}
              emptyMessage={t('reportNoSalesInPeriod')}
            />
          </div>

          <PeakHoursChart peakHours={peakHours} loading={peakLoading && queryEnabled} periodLabel={last30Label} />
        </div>

      </div>
    </div>
  )
}
