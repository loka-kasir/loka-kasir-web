import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, PackageMinus, PiggyBank, Ghost } from 'lucide-react'
import Header from '@/components/layout/Header'
import StatCard from '@/components/ui/StatCard'
import { DataTable } from '@/components/ui/Table'
import { getDeadStock, type DeadStockItem } from '@/api/inventoryReports'
import { useOutletStore } from '@/store/outletStore'
import { formatCurrency } from '@/lib/utils'
import { formatStockQuantity } from '@/lib/money'
import { exportToCSV, csvFilename } from '@/lib/exportUtils'
import { activeLocale, t } from '@/lib/i18n'

const PRESETS = [30, 60, 90]
const itemName = (it: DeadStockItem) => (it.variant_name ? `${it.name} — ${it.variant_name}` : it.name)

/** Barang Tidak Laku — sama dengan laporan di aplikasi: barang berstok yang
 *  tidak terjual selama N hari, dan modal yang tertahan di sana. */
export default function DeadStockPage() {
  const outletId = useOutletStore(s => s.selected?.id)
  const [days, setDays] = useState(60)
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dead-stock', outletId ?? null, days],
    queryFn: () => getDeadStock({ days, outlet_id: outletId }),
    select: res => res.data.data,
  })
  const items = data?.items ?? []
  const locale = activeLocale()
  const exportCsv = () => exportToCSV(items.map(it => ({
    [t('dsProduct')]: itemName(it), SKU: it.sku, [t('dsCategory')]: it.category_name,
    [t('dsQty')]: it.quantity, [t('dsValue')]: it.value,
    [t('dsLastSold')]: it.last_sold_at ? new Date(it.last_sold_at).toISOString().slice(0, 10) : '',
  })), csvFilename('barang-tidak-laku'))

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('dsTitle')} subtitle={t('dsHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map(d => (
            <button key={d} type="button" onClick={() => setDays(d)} data-dead-days={d}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${days === d ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
              {t('dsDays', { n: d })}
            </button>
          ))}
          <button type="button" onClick={exportCsv} disabled={!items.length}
            className="ml-auto flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted disabled:opacity-40">
            <Download className="size-4" />CSV
          </button>
        </div>
        {data && (
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard title={t('dsItems')} value={String(data.summary.item_count)} icon={<PackageMinus className="size-4" />} />
            <StatCard title={t('dsValue')} value={formatCurrency(data.summary.value)} icon={<PiggyBank className="size-4" />} />
            <StatCard title={t('dsNeverSold')} value={String(data.summary.never_sold_count)} icon={<Ghost className="size-4" />} />
          </div>
        )}
        <DataTable<DeadStockItem>
          loading={isLoading} error={error} onRetry={() => void refetch()}
          data={items} emptyMessage={t('dsEmpty')}
          columns={[
            { key: 'name', label: t('dsProduct'), render: r => (
              <div><p className="font-medium">{itemName(r)}</p><p className="text-xs text-muted-foreground">{[r.sku, r.category_name].filter(Boolean).join(' · ')}</p></div>
            ) },
            { key: 'qty', label: t('dsQty'), render: r => formatStockQuantity(r.quantity, r.is_weight_based, r.weight_unit) },
            { key: 'value', label: t('dsValue'), render: r => r.cost_source === 'none' ? '–' : formatCurrency(r.value) },
            { key: 'last', label: t('dsLastSold'), render: r => r.last_sold_at
              ? `${new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(r.last_sold_at))} · ${t('dsDaysAgo', { n: r.days_since_sale ?? 0 })}`
              : t('dsNeverSoldShort') },
          ]}
        />
      </div>
    </div>
  )
}
