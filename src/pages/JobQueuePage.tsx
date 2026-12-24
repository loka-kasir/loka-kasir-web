import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Clipboard } from '@/components/icons/loka'
import EmptyState from '@/components/ui/EmptyState'
import Header from '@/components/layout/Header'
import { getTransactions, updateOrderStatus } from '@/api/transactions'
import { useAuthStore } from '@/store/authStore'
import { useOutletStore } from '@/store/outletStore'
import { formatCurrency, getErrorMessage, toTitleCase } from '@/lib/utils'
import { activeLocale, t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'
import type { MessageKey } from '@/lib/messages'

/** Alur status per archetype — sama dengan OrderArchetype.validNextStatuses di aplikasi. */
const FLOWS: Record<string, Record<string, string[]>> = {
  DELAYED_SERVICE: { received: ['processing', 'canceled'], processing: ['completed'], completed: ['picked_up'] },
  BOOKING: { booked: ['confirmed', 'canceled'], confirmed: ['ongoing'], ongoing: ['completed'] },
  CUSTOM_PROJECT: { request: ['quotation', 'canceled'], quotation: ['approved', 'canceled'], approved: ['production'], production: ['done'] },
}

/** Antrean Kerja (laundry, bengkel, salon, percetakan) — padanan layar
 *  Antrean di aplikasi. Perpindahan status bersyarat di server: bila perangkat
 *  lain sudah memindahkannya, permintaan ini ditolak lalu daftar dimuat ulang. */
export default function JobQueuePage() {
  const outletId = useOutletStore(s => s.selected?.id)
  const user = useAuthStore(s => s.user)
  const archetype = (user?.business?.business_vertical?.order_archetype || user?.business?.business_type?.order_archetype || '').toUpperCase()
  const flow = FLOWS[archetype] ?? FLOWS.DELAYED_SERVICE
  const statuses = Object.keys(flow).concat(Object.values(flow).flat()).filter((v, i, a) => v !== 'canceled' && a.indexOf(v) === i)
  const [status, setStatus] = useState<string>('open')
  const qc = useQueryClient()
  const locale = activeLocale()
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['job-queue', outletId ?? null, status],
    queryFn: () => getTransactions({ outlet_id: outletId, fulfillment_status: status, sort_by: 'created_at', order_by: 'asc', limit: 100 })
      .then(r => r.data.data?.results ?? []),
    refetchInterval: 15_000,
  })
  const advance = useMutation({
    mutationFn: (v: { id: string; next: string }) => updateOrderStatus(v.id, v.next, user?.id),
    onSuccess: () => toast.success(t('saved')),
    onError: e => toast.error(getErrorMessage(e)),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['job-queue'] }),
  })
  const label = (s: string) => t(`jqStatus_${s}` as MessageKey) || s
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('jqTitle')} subtitle={t('jqHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap gap-2">
          {['open', ...statuses].map(s => (
            <button key={s} type="button" onClick={() => setStatus(s)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${status === s ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
              {s === 'open' ? t('jqOpen') : label(s)}
            </button>
          ))}
        </div>
        {isLoading ? <p className="text-sm text-muted-foreground">{t('loading')}</p> : error ? <p role="alert" className="text-sm text-destructive">{getErrorMessage(error)}</p> : data.length === 0 ? <div className="rounded-2xl border border-border bg-card"><EmptyState icon={<Clipboard size={26} />} title={t('jqEmpty')} /></div> : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.map(tx => {
              const cur = tx.fulfillment_status ?? ''
              return (
                <section key={tx.transaction_id} className="rounded-xl border border-border bg-card p-4 space-y-2" data-job={tx.transaction_id}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold">{tx.queue_number ? `#${tx.queue_number}` : tx.bill_number}</p>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">{label(cur)}</span>
                  </div>
                  <p className="text-sm">{tx.customer?.name ? toTitleCase(tx.customer.name) : '–'}</p>
                  <p className="text-xs text-muted-foreground">{formatCurrency(tx.final_price)} · {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(tx.created_at))}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(flow[cur] ?? []).map(next => (
                      <button key={next} type="button" disabled={advance.isPending}
                        onClick={async () => { if (next !== 'canceled' || await confirmDialog(t('jqCancelConfirm'), { confirmLabel: t('actionCancelOrder'), cancelLabel: t('bmCancelKeep'), danger: true })) advance.mutate({ id: tx.transaction_id, next }) }}
                        className={next === 'canceled' ? 'rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-red-600' : 'rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground'}>
                        {label(next)}
                      </button>
                    ))}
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
