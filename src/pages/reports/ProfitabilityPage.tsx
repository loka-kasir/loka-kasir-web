import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { TrendingUp, Cart as ShoppingCart, Money as DollarSign, Percent, MinusCircle, Pulse as Activity, Settings, AlertCircle } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import StatCard from '@/components/ui/StatCard'
import ExportMenu from '@/components/ui/ExportMenu'
import { TableNoMatchRow, TablePagerBar, TableSearchInput } from '@/components/ui/TableTools'
import { useTableView } from '@/lib/tableView'
import { getProfitabilityReport } from '@/api/profitability'
import { getBusinessOpex } from '@/api/businessOpex'
import { formatCurrency } from '@/lib/utils'
import type { ProductProfitability, BusinessOpex } from '@/types'
import { formatNumber, formatStockQuantity, formatPercent } from '@/lib/money'
import { t } from '@/lib/i18n'
import { productHasCost } from '@/lib/profitability'
import { PERMS, usePermissions } from '@/hooks/usePermissions'
import ReportDateRange from '@/components/reports/ReportDateRange'
import { monthStartISO } from '@/lib/reportRange'
import { todayISODate } from '@/lib/utils'

// ── Period selector ────────────────────────────────────────────────────────

// Fungsi, bukan konstanta: isinya memanggil t(), dan konstanta modul
// dievaluasi sekali saat berkas dimuat — bahasanya akan terkunci pada yang
// kebetulan aktif saat itu dan tidak ikut berubah saat pengguna menggantinya.
const periods = () => [
  { key: '7d', label: t('range7Days') },
  { key: '30d', label: t('range30Days') },
  { key: '90d', label: t('range90Days') },
  // Rentang bebas: pemilik membandingkan bulan lalu atau satu minggu promo,
  // bukan hanya "N hari terakhir" yang bergeser setiap hari.
  { key: 'custom', label: t('profitRangeCustom') },
] as const

type PeriodKey = ReturnType<typeof periods>[number]['key']

// ── Margin badge ───────────────────────────────────────────────────────────

function MarginBadge({ margin }: { margin: number }) {
  if (margin >= 30) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 dark:bg-green-500/15 text-green-700 dark:text-green-400">
        {formatPercent(margin)}
      </span>
    )
  }
  if (margin >= 15) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-yellow-100 dark:bg-yellow-500/15 text-yellow-700 dark:text-yellow-400">
        {formatPercent(margin)}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 dark:bg-red-500/15 text-red-600 dark:text-red-400">
      {formatPercent(margin)}
    </span>
  )
}

// ── Loading skeletons ──────────────────────────────────────────────────────

function SkeletonStatCards() {
  return (
    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="rounded-2xl p-5 border border-border bg-card animate-pulse">
          <div className="flex items-start justify-between">
            <div className="space-y-2 flex-1 mr-4">
              <div className="h-3 bg-muted rounded w-24" />
              <div className="h-8 bg-muted rounded w-32" />
            </div>
            <div className="w-10 h-10 bg-muted rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  )
}

function SkeletonTableRows() {
  return (
    <>
      {Array.from({ length: 6 }).map((_, i) => (
        <tr key={i} className="animate-pulse">
          {Array.from({ length: 6 }).map((_, j) => (
            <td key={j} className="px-4 py-3">
              <div className="h-4 bg-muted rounded w-full" />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}

// ── Product row ────────────────────────────────────────────────────────────
//
// Kolom "terjual" memakai [formatStockQuantity]: barang terukur menyimpan
// kuantitasnya dalam gram, jadi lima kilogram beras tercetak "5 kg", bukan
// "5000".

export function ProductRow({ product }: { product: ProductProfitability }) {
  return (
    <tr className="hover:bg-muted transition-colors">
      <td className="min-w-36 px-4 py-3 text-sm font-medium text-foreground">{product.product_name}</td>
      <td className="px-4 py-3 text-sm text-muted-foreground text-center">
        {formatStockQuantity(product.units_sold, product.is_weight_based, null, product.weight_unit)}
      </td>
      <td className="px-4 py-3 text-sm text-muted-foreground text-right">{formatCurrency(product.revenue)}</td>
      {productHasCost(product) ? <>
        <td className="px-4 py-3 text-sm text-muted-foreground text-right">{formatCurrency(product.total_cogs)}</td>
        <td className={`px-4 py-3 text-sm font-semibold text-right ${product.gross_profit >= 0 ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
          {formatCurrency(product.gross_profit)}
        </td>
        <td className="px-4 py-3 text-center"><MarginBadge margin={product.gross_margin} /></td>
      </> : <td colSpan={3} className="px-4 py-3 text-sm text-muted-foreground">{t('profitCostMissing')}</td>}
    </tr>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function ProfitabilityPage() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const canSeeInventory = can(PERMS.INVENTORY_VIEW)
  const [period, setPeriod] = useState<PeriodKey>('30d')
  const [range, setRange] = useState(() => ({ from: monthStartISO(), to: todayISODate() }))
  const isCustom = period === 'custom'

  const { data, isLoading, isError } = useQuery({
    queryKey: ['profitability-report', period, isCustom ? range : null],
    queryFn: () => getProfitabilityReport(period, isCustom ? { start_date: range.from, end_date: range.to } : undefined),
    select: (res) => res.data.data,
    enabled: !isCustom || (!!range.from && !!range.to),
  })

  const { data: opex } = useQuery({
    queryKey: ['business-opex'],
    queryFn: getBusinessOpex,
    select: (res) => res.data.data as BusinessOpex | undefined,
  })

  const costsComplete = data?.costs_complete ?? (data?.products.every(productHasCost) ?? true)
  const netProfit = data?.net_profit ?? (data?.gross_profit ?? 0) - (opex?.monthly_fixed_costs ?? 0)
  const netMargin = data?.net_margin ?? (data?.total_revenue ? (netProfit / data.total_revenue) * 100 : 0)

  const products = data?.products ?? []
  const tv = useTableView(products)
  const exportRows = () => tv.view.map(p => ({
    [t('labelProduct')]: p.product_name,
    [t('labelSold')]: p.is_weight_based ? p.units_sold / 1000 : p.units_sold,
    [t('labelRevenue')]: p.revenue,
    [t('labelProductCost')]: productHasCost(p) ? p.total_cogs : '',
    [t('profitGross')]: productHasCost(p) ? p.gross_profit : '',
    [t('labelProfitMargin')]: productHasCost(p) ? Math.round(p.gross_margin * 10) / 10 : '',
  }))

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <Header title={t('navProfitability')} subtitle={t('profitPageSubtitle')} />

      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-6">
        {/* Period selector */}
        <div className="flex max-w-full gap-1 overflow-x-auto bg-muted p-1 rounded-xl w-fit sm:gap-2">
          {periods().map((p) => (
            <button
              key={p.key}
              onClick={() => setPeriod(p.key)}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 text-sm font-semibold rounded-lg transition sm:px-4 ${
                period === p.key ? 'bg-card shadow text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {isCustom && <ReportDateRange from={range.from} to={range.to} onChange={setRange} />}
        {/* Biaya operasional dipotong sebanding panjang rentang — angka
            harinya ditampilkan supaya laba bersih rentang pendek tidak
            terbaca sebagai sewa sebulan penuh. */}
        {isCustom && data?.days != null && (data.overhead_cost ?? 0) > 0 && (
          <p className="text-xs text-muted-foreground">{t('profitOpexProrated', { days: data.days })}</p>
        )}

        {/* Error state */}
        {isError && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/30 rounded-xl px-4 py-3 text-sm text-red-600 dark:text-red-400">
            {t('profitLoadFailed')}
          </div>
        )}

        {/* Stat cards */}
        {isLoading ? (
          <SkeletonStatCards />
        ) : (
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <StatCard
              title={t('profitTotalRevenue')}
              value={formatCurrency(data?.total_revenue ?? 0)}
              icon={<DollarSign size={18} />}
              color="blue"
              loading={isLoading}
            />
            <StatCard
              title={t('profitTotalCost')}
              value={costsComplete ? formatCurrency(data?.total_cogs ?? 0) : '—'}
              icon={<ShoppingCart size={18} />}
              color="orange"
              loading={isLoading}
            />
            <StatCard
              title={t('profitGross')}
              value={costsComplete ? formatCurrency(data?.gross_profit ?? 0) : '—'}
              icon={<TrendingUp size={18} />}
              color="green"
              loading={isLoading}
            />
            <StatCard
              title={t('profitGrossMargin')}
              value={costsComplete ? formatPercent(data?.gross_margin ?? 0) : '—'}
              icon={<Percent size={18} />}
              color="purple"
              loading={isLoading}
            />
            <StatCard
              title={t('profitNet')}
              value={costsComplete ? formatCurrency(netProfit) : '—'}
              icon={<MinusCircle size={18} />}
              color={netProfit >= 0 ? 'green' : 'red'}
              loading={isLoading}
            />
            <StatCard
              title={t('profitNetMargin')}
              value={costsComplete ? formatPercent(netMargin) : '—'}
              icon={<Activity size={18} />}
              color={netMargin >= 0 ? 'green' : 'red'}
              loading={isLoading}
            />
          </div>
        )}

        {/* Table */}
        <div className="bg-card rounded-2xl border border-border overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="flex-1 min-w-0 max-sm:basis-full text-sm font-semibold text-foreground">{t('profitBreakdown')}</h2>
              {products.length > 5 && <TableSearchInput value={tv.query} onChange={tv.setQuery} />}
              <ExportMenu rows={exportRows} filename="profitabilitas-produk" title={t('navProfitability')} disabled={!products.length} />
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">{t('profitSortedBy')}</p>
            <p className="text-xs text-muted-foreground mt-1">{t('profitCostSourceHint')}</p>
            {/* Modal yang kosong dibetulkan di halaman harga modal massal —
                tautannya hanya tampil saat memang ada yang kosong, dan hanya
                bagi yang boleh melihat inventaris. */}
            {!costsComplete && (
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                {t('profitCostIncomplete')}
                {canSeeInventory && (
                  <>
                    {' '}
                    <button type="button" onClick={() => navigate('/products/base-prices')} className="font-semibold underline underline-offset-2 hover:text-amber-900 dark:hover:text-amber-300">
                      {t('bpProfitCallout')}
                    </button>
                  </>
                )}
              </p>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-muted text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-semibold">{t('labelProduct')}</th>
                  <th className="px-4 py-3 font-semibold text-center">{t('labelSold')}</th>
                  <th className="px-4 py-3 font-semibold text-right">{t('labelRevenue')}</th>
                  <th className="px-4 py-3 font-semibold text-right">{t('labelProductCost')}</th>
                  <th className="px-4 py-3 font-semibold text-right">{t('profitGross')}</th>
                  <th className="px-4 py-3 font-semibold text-center">{t('labelProfitMargin')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading && <SkeletonTableRows />}
                {!isLoading && products.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-16 text-center">
                      <div className="flex flex-col items-center gap-3 text-muted-foreground">
                        <TrendingUp size={40} className="text-muted-foreground" />
                        <p className="text-sm font-medium text-muted-foreground">{t('profitNoSales')}</p>
                        <p className="text-xs text-muted-foreground">
                          {t('profitNoSalesBody')}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
                {!isLoading && tv.noMatch && <TableNoMatchRow colSpan={6} />}
                {!isLoading && tv.visible.map((product) => (
                  <ProductRow key={product.product_id} product={product} />
                ))}
              </tbody>
            </table>
          </div>
          <TablePagerBar view={tv} />
        </div>

        {/* Opex breakdown info card */}
        {opex ? (
          <div className="bg-card rounded-2xl border border-border p-5 space-y-3">
            <h2 className="text-sm font-semibold text-foreground">{t('opexBreakdown')}</h2>
            <div className="flex flex-wrap gap-6">
              <div>
                <p className="text-xs text-muted-foreground">{t('opexMonthlyFixed')}</p>
                <p className="text-base font-semibold text-foreground">
                  {formatCurrency(opex.monthly_fixed_costs)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('opexTargetVolume')}</p>
                <p className="text-base font-semibold text-foreground">
                  {t('unitCountLabel', { count: formatNumber(opex.target_sales_volume) })}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('opexPerProduct')}</p>
                <p className="text-base font-semibold text-foreground">
                  {formatCurrency(opex.overhead_per_item)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('opexTargetMargin')}</p>
                <p className="text-base font-semibold text-foreground">
                  {opex.default_margin}%
                </p>
              </div>
            </div>
          </div>
        ) : (
          <button
            onClick={() => navigate('/settings/finance')}
            className="w-full flex items-center gap-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-2xl px-5 py-4 text-left hover:bg-amber-100 dark:hover:bg-amber-500/15 transition group"
          >
            <AlertCircle size={18} className="text-amber-500 dark:text-amber-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">{t('opexNotSet')}</p>
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                {t('opexNotSetBody')}
              </p>
            </div>
            <Settings size={15} className="text-amber-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 shrink-0 transition" />
          </button>
        )}
      </div>
    </div>
  )
}
