import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useKeysetPager } from '@/lib/keyset'
import { Box as Package, ArrowDown, ArrowUp, Refresh as RefreshCw, Store as GitBranch, CalendarRange, X, Production as Factory } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import Pagination from '@/components/ui/Pagination'
import Badge from '@/components/ui/Badge'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { getStockMovementsByBusiness } from '@/api/stock'
import { useAuthStore } from '@/store/authStore'
import { useOutletStore } from '@/store/outletStore'
import type { StockMovement } from '@/types'
import { formatDateTime } from '@/lib/utils'
import { formatStockQuantity } from '@/lib/money'
import { t } from '@/lib/i18n'
import ExportMenu from '@/components/ui/ExportMenu'

type MovementType = StockMovement['type']

// Fungsi, bukan konstanta: isinya memanggil t(), dan konstanta modul
// dievaluasi sekali saat berkas dimuat — bahasanya akan terkunci pada yang
// kebetulan aktif saat itu.
const typeConfig = (): Record<MovementType, { label: string; variant: 'green' | 'red' | 'yellow' | 'blue' | 'purple' | 'gray'; icon: React.ReactNode }> => ({
  IN:         { label: t('movementIn'),        variant: 'green',  icon: <ArrowDown size={12} /> },
  OUT:        { label: t('movementOut'),       variant: 'red',    icon: <ArrowUp size={12} /> },
  SALE:       { label: t('movementSold'),      variant: 'blue',   icon: <ArrowUp size={12} /> },
  REFUND:     { label: t('movementRefund'),    variant: 'yellow', icon: <RefreshCw size={12} /> },
  ADJUSTMENT: { label: t('movementAdjustment'), variant: 'purple', icon: <RefreshCw size={12} /> },
  TRANSFER:   { label: t('movementTransfer'),  variant: 'gray',   icon: <GitBranch size={12} /> },
  // Tanda dari jumlahnya: komponen keluar negatif, barang jadi masuk positif.
  PRODUCTION: { label: t('pdnMovType'),        variant: 'blue',   icon: <Factory size={12} /> },
  PRODUCTION_VOID: { label: t('pdnMovTypeVoid'), variant: 'gray', icon: <Factory size={12} /> },
})

function typeBadge(type: MovementType) {
  const cfg = typeConfig()[type] ?? { label: type, variant: 'gray' as const, icon: null }
  return (
    <Badge variant={cfg.variant}>
      <span className="flex items-center gap-1">{cfg.icon}{cfg.label}</span>
    </Badge>
  )
}

export default function StockMovementPage() {
  const { user } = useAuthStore()
  const { selected: selectedOutlet } = useOutletStore()
  const businessId = user?.business?.id ?? ''

  const [page, setPage] = useState(1)
  const [typeFilter, setTypeFilter] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const hasDateFilter = !!startDate || !!endDate

  const outletId = selectedOutlet?.id

  // Halaman berurutan memakai cursor keyset (lib/keyset.ts) — tidak ada OFFSET.
  const pager = useKeysetPager(JSON.stringify({ businessId, typeFilter, outletId, startDate, endDate }))
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['stock-movements', { businessId, page, type: typeFilter, outlet_id: outletId, startDate, endDate }],
    queryFn: async () => {
      const res = await getStockMovementsByBusiness(businessId, {
        page,
        limit: 30,
        cursor: pager.cursorFor(page),
        type: typeFilter || undefined,
        outlet_id: outletId || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      })
      pager.record(page, res.data.pagination?.next_cursor, res.data.pagination?.total)
      return res
    },
    enabled: !!businessId,
  })

  const movements = data?.data?.data ?? []
  const rawPagination = data?.data?.pagination
  const pagination = rawPagination ? { ...rawPagination, total: pager.total(rawPagination.total) } : undefined

  const handleExport = () => {
    const rows = movements.map(m => ({
      [t('labelTime')]: formatDateTime(m.created_at),
      [t('labelProduct')]: m.product?.name ?? m.product_id,
      [t('labelOutlet')]: m.outlet?.name ?? '-',
      [t('labelTypeShort')]: typeConfig()[m.type]?.label ?? m.type,
      [t('labelQuantity')]: formatStockQuantity(m.quantity, m.product?.is_weight_based, m.product?.unit?.name, m.product?.weight_unit),
      [t('labelReference')]: m.reference_type ?? '-',
    }))
    return rows
  }

  const columns = [
    {
      key: 'created_at',
      label: t('labelTime'),
      render: (row: StockMovement) => (
        <span className="text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(row.created_at)}</span>
      ),
    },
    {
      key: 'product',
      label: t('labelProduct'),
      render: (row: StockMovement) => (
        <div className="flex items-center gap-2">
          <Package size={14} className="text-muted-foreground shrink-0" />
          <span className="text-sm text-foreground">{row.product?.name ?? row.product_id.slice(0, 8) + '...'}</span>
        </div>
      ),
    },
    {
      key: 'outlet',
      label: t('labelOutlet'),
      render: (row: StockMovement) => (
        <span className="text-xs text-muted-foreground">{row.outlet?.name ?? '-'}</span>
      ),
    },
    {
      key: 'type',
      label: t('labelTypeShort'),
      render: (row: StockMovement) => typeBadge(row.type),
    },
    {
      key: 'quantity',
      label: t('labelQuantity'),
      render: (row: StockMovement) => {
        const isPositive = ['IN', 'REFUND'].includes(row.type) || (row.type.startsWith('PRODUCTION') && row.quantity > 0)
        const isNegative = ['OUT', 'SALE'].includes(row.type)
        const color = isPositive ? 'text-green-700 dark:text-green-400' : isNegative ? 'text-red-600 dark:text-red-400' : 'text-foreground'
        const prefix = isPositive ? '+' : isNegative ? '-' : ''
        const body = formatStockQuantity(Math.abs(row.quantity), row.product?.is_weight_based, row.product?.unit?.name, row.product?.weight_unit)
        const sign = row.quantity < 0 ? '-' : prefix
        return <span className={`text-sm font-semibold ${color}`}>{sign}{body}</span>
      },
    },
    {
      key: 'reference',
      label: t('labelReference'),
      render: (row: StockMovement) => (
        <span className="text-xs font-mono text-muted-foreground">
          {row.reference_type ? `${row.reference_type}` : '-'}
        </span>
      ),
    },
  ]

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header
        title={t('navStockHistory')}
        subtitle={selectedOutlet ? t('stockMovementSubtitleOutlet', { outlet: selectedOutlet.name }) : t('movementPageSubtitle')}
      />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        <div className="bg-card rounded-2xl border border-border">
          <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
            {/* Type filter */}
            <SearchableSelect
              value={typeFilter}
              onChange={(v) => { setTypeFilter(v); setPage(1) }}
              options={[
                { value: '', label: t('labelAllTypes') },
                ...(Object.keys(typeConfig()) as MovementType[]).map((type) => ({ value: type, label: typeConfig()[type].label })),
              ]}
              clearable={false}
              size="sm"
              label={t('labelType')}
              className="w-auto min-w-44"
            />

            {/* Date range */}
            <div className="flex w-full items-center gap-1.5 sm:w-auto">
              <CalendarRange size={14} className="hidden sm:block text-muted-foreground shrink-0" />
              <input
                type="date"
                aria-label={t('cashDiscFrom')}
                value={startDate}
                onChange={(e) => { setStartDate(e.target.value); setPage(1) }}
                className="min-w-0 flex-1 sm:flex-none py-2 px-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-muted-foreground"
              />
              <span className="text-muted-foreground text-xs">—</span>
              <input
                type="date"
                aria-label={t('cashDiscTo')}
                value={endDate}
                onChange={(e) => { setEndDate(e.target.value); setPage(1) }}
                className="min-w-0 flex-1 sm:flex-none py-2 px-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-muted-foreground"
              />
              {hasDateFilter && (
                <button onClick={() => { setStartDate(''); setEndDate(''); setPage(1) }} className="p-1 text-muted-foreground hover:text-red-500 dark:hover:text-red-400 transition" title={t('actionReset')} aria-label={t('actionReset')}>
                  <X size={14} />
                </button>
              )}
            </div>

            {selectedOutlet && (
              <div className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 px-3 py-2 rounded-xl font-medium">
                <GitBranch size={12} />
                {selectedOutlet.name}
              </div>
            )}

            <p className="text-sm text-muted-foreground ml-auto">
              {t('totalColon')} <span className="font-semibold text-foreground">{pagination?.total ?? 0}</span>
            </p>
            <ExportMenu rows={handleExport} filename="pergerakan-stok" title={t('navStockHistory')} disabled={!movements.length} />
          </div>

          <DataTable serverPaginated
            columns={columns as never[]}
            data={movements as never[]}
            loading={isLoading} error={error} onRetry={refetch}
          />
          <Pagination page={page} total={pagination?.total ?? 0} limit={30} onChange={setPage} />
        </div>
      </div>
    </div>
  )
}
