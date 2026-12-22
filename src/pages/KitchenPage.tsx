import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { ChefHat } from '@/components/icons/loka'
import EmptyState from '@/components/ui/EmptyState'
import Header from '@/components/layout/Header'
import { bulkKitchenStatus, getKitchenOrders, markServed, setKitchenItemStatus, type KitchenItem, type KitchenStatus } from '@/api/kitchen'
import { useOutletStore } from '@/store/outletStore'
import { getErrorMessage } from '@/lib/utils'
import { activeLocale, t } from '@/lib/i18n'

const NEXT: Partial<Record<KitchenStatus, KitchenStatus>> = { WAITING: 'PREPARING', PREPARING: 'READY' }
const TONE: Record<KitchenStatus, string> = {
  WAITING: 'bg-muted text-muted-foreground', PREPARING: 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300', READY: 'bg-green-100 dark:bg-green-500/15 text-green-800 dark:text-green-300', SERVED: 'bg-blue-100 dark:bg-blue-500/15 text-blue-800 dark:text-blue-300',
}

/** Pesanan Dapur di web — padanan layar Pesanan Dapur aplikasi. Perubahan
 *  status dikunci di server per baris (perangkat lain yang mengubah baris
 *  yang sama tidak saling menimpa), dan daftar dimuat ulang tiap 10 detik. */
export default function KitchenPage() {
  const outletId = useOutletStore(s => s.selected?.id)
  const qc = useQueryClient()
  const locale = activeLocale()
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['kitchen-orders', outletId ?? null],
    queryFn: () => getKitchenOrders(outletId),
    refetchInterval: 10_000,
  })
  const run = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['kitchen-orders'] }),
    onError: e => toast.error(getErrorMessage(e)),
  })
  const label = (s: KitchenStatus) => t(`kdsStatus_${s}`)
  const orders = data.filter(o => o.items.some(i => i.kitchen_status !== 'SERVED'))
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('kdsTitle')} subtitle={t('kdsHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        {isLoading ? <p className="text-sm text-muted-foreground">{t('loading')}</p> : error ? (
          <p role="alert" className="text-sm text-destructive">{getErrorMessage(error)}</p>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card"><EmptyState icon={<ChefHat size={26} />} title={t('kdsEmpty')} /></div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {orders.map(o => {
              const active = o.items.filter(i => i.kitchen_status !== 'SERVED')
              const allReady = active.every(i => i.kitchen_status === 'READY')
              return (
                <section key={o.transaction_id} className="rounded-xl border border-border bg-card p-4 space-y-3" data-kds-order={o.transaction_id}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{o.table?.number ? t('kdsTable', { n: o.table.number }) : o.queue_number ? `#${o.queue_number}` : o.bill_number}</p>
                      <p className="text-xs text-muted-foreground">{[o.order_type?.name, o.customer?.name].filter(Boolean).join(' · ')}</p>
                    </div>
                    <span className="text-xs text-muted-foreground">{new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date(o.created_at))}</span>
                  </div>
                  {o.notes && <p className="rounded bg-amber-50 dark:bg-amber-500/15 px-2 py-1 text-xs text-amber-800 dark:text-amber-300">{o.notes}</p>}
                  <ul className="space-y-2">
                    {active.map((i: KitchenItem) => (
                      <li key={i.id} className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{i.quantity}× {i.name}</p>
                          {i.note && <p className="text-xs text-muted-foreground">{i.note}</p>}
                        </div>
                        <button type="button" disabled={!NEXT[i.kitchen_status] || run.isPending}
                          onClick={() => run.mutate(() => setKitchenItemStatus(i.id, NEXT[i.kitchen_status]!))}
                          className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${TONE[i.kitchen_status]} disabled:cursor-default`}>
                          {label(i.kitchen_status)}{NEXT[i.kitchen_status] ? ` → ${label(NEXT[i.kitchen_status]!)}` : ''}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="flex gap-2">
                    {!allReady && (
                      <button type="button" disabled={run.isPending} className="flex-1 rounded-lg border border-border px-3 py-2 text-xs font-semibold"
                        onClick={() => run.mutate(() => bulkKitchenStatus(o.transaction_id, ['WAITING', 'PREPARING'], 'READY'))}>{t('kdsAllReady')}</button>
                    )}
                    {allReady && (
                      <button type="button" disabled={run.isPending} className="flex-1 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
                        onClick={() => run.mutate(() => markServed(o.transaction_id))}>{t('kdsServed')}</button>
                    )}
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
