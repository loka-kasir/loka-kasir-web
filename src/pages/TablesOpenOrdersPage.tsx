import { useQuery } from '@tanstack/react-query'
import Header from '@/components/layout/Header'
import OutletRequiredState from '@/components/ui/OutletRequiredState'
import { DataTable } from '@/components/ui/Table'
import { getTablesByOutlet } from '@/api/tables'
import { getOpenOrders } from '@/api/transactions'
import { useOutletStore } from '@/store/outletStore'
import { formatCurrency, toTitleCase } from '@/lib/utils'
import { activeLocale, t } from '@/lib/i18n'
import type { Transaction } from '@/types'

/** Meja & Pesanan Terbuka — pantauan dari web, sama dengan Daftar Meja dan
 *  Pesanan Terbuka di aplikasi. Menagih, memindah, dan menggabung nota tetap
 *  dari kasir (butuh shift terbuka, dan nota dikunci per baris di server). */
export default function TablesOpenOrdersPage() {
  const outletId = useOutletStore(s => s.selected?.id) ?? ''
  const locale = activeLocale()
  const tables = useQuery({
    queryKey: ['tables-board', outletId],
    queryFn: () => getTablesByOutlet(outletId, { limit: 200 }).then(r => r.data.data ?? []),
    enabled: !!outletId, refetchInterval: 15_000,
  })
  const orders = useQuery({ queryKey: ['open-orders', outletId], queryFn: () => getOpenOrders(outletId), enabled: !!outletId, refetchInterval: 15_000 })
  const tone = { available: 'border-green-200 dark:border-green-500/30 bg-green-50 dark:bg-green-500/15 text-green-800 dark:text-green-300', occupied: 'border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300', reserved: 'border-blue-200 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/15 text-blue-800 dark:text-blue-300' } as const
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('tbTitle')} subtitle={t('tbHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-6">
        {!outletId ? <OutletRequiredState /> : (
          <>
            <section className="space-y-2">
              <p className="font-semibold">{t('tbTables')}</p>
              {(tables.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">{t('tbNoTables')}</p>}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
                {(tables.data ?? []).map(tb => (
                  <div key={tb.id} className={`rounded-lg border p-3 text-center ${tone[tb.status] ?? tone.available}`}>
                    <p className="font-semibold">{tb.number}</p>
                    <p className="text-[11px]">{t(`tbStatus_${tb.status}`)}</p>
                  </div>
                ))}
              </div>
            </section>
            <section className="space-y-2">
              <p className="font-semibold">{t('tbOpenOrders')}</p>
              <DataTable<Transaction> framed
                loading={orders.isLoading} error={orders.isError} onRetry={() => void orders.refetch()} data={orders.data ?? []} emptyMessage={t('tbNoOrders')}
                columns={[
                  { key: 'bill', label: t('qtNumber'), render: o => <span className="font-mono text-xs">{o.bill_number}</span> },
                  { key: 'cust', label: t('qtRecipient'), render: o => o.customer?.name ? toTitleCase(o.customer.name) : '–' },
                  { key: 'items', label: t('tbItems'), render: o => (o.items ?? []).reduce((n, i) => n + (i.quantity ?? 0), 0) },
                  { key: 'total', label: t('qtTotal'), render: o => formatCurrency(o.final_price) },
                  { key: 'time', label: t('tmStarted'), render: o => new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date(o.created_at)) },
                ]}
              />
            </section>
          </>
        )}
      </div>
    </div>
  )
}
