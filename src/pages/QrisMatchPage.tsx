import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Refresh as RefreshCw } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import EmptyState from '@/components/ui/EmptyState'
import QueryErrorState from '@/components/ui/QueryErrorState'
import { Button } from '@/components/ui/button'
import { TableSearchInput } from '@/components/ui/TableTools'
import {
  getPendingQrisBills, getQrisNotifications, matchQrisNotification,
  type PendingQrisBill, type QrisNotification, type QrisNotifStatus,
} from '@/api/qrisStatic'
import { useOutletStore } from '@/store/outletStore'
import { PERMS, usePermissions } from '@/hooks/usePermissions'
import { formatCurrency, formatDateTime, getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

const STATUS: Record<QrisNotifStatus, { key: MessageKey; cls: string }> = {
  matched: { key: 'qmAlreadyUsed', cls: 'bg-green-500/10 text-green-700 dark:text-green-400' },
  unmatched: { key: 'qmNotMatched', cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-300' },
  ambiguous: { key: 'qmStatusAmbiguous', cls: 'bg-orange-500/10 text-orange-700 dark:text-orange-400' },
  duplicate: { key: 'qmStatusDuplicate', cls: 'bg-muted text-muted-foreground' },
  ignored: { key: 'qmStatusIgnored', cls: 'bg-muted text-muted-foreground' },
}
/** Yang belum dipakai melunasi apa pun dan memang dana masuk. */
const usable = (n: QrisNotification) => n.status === 'unmatched' || n.status === 'ambiguous'

/**
 * Cocokkan Pembayaran QRIS — padanan layar di aplikasi kasir.
 *
 * QRIS statis tidak punya webhook: aplikasi kasir Android membaca notifikasi
 * bank lalu server mencocokkannya otomatis. Bila gagal (nominal kembar, HP
 * berbeda, tagihan kedaluwarsa), operator memilih notifikasinya, menunjuk
 * tagihannya, dan server mencatat siapa yang mencocokkan.
 */
export default function QrisMatchPage() {
  const qc = useQueryClient()
  const outletId = useOutletStore(s => s.selected?.id)
  const { can } = usePermissions()
  const canMatch = can(PERMS.POS_DO_PAYMENT)
  const [onlyOpen, setOnlyOpen] = useState(true)
  const [query, setQuery] = useState('')
  const [notif, setNotif] = useState<QrisNotification | null>(null)
  const [bill, setBill] = useState<PendingQrisBill | null>(null)

  const notifs = useQuery({
    queryKey: ['qris-notifications', outletId],
    queryFn: () => getQrisNotifications({ outlet_id: outletId, limit: 200 }),
    select: r => r.data.data ?? [],
  })
  const bills = useQuery({
    queryKey: ['qris-pending-bills', outletId],
    queryFn: () => getPendingQrisBills({ outlet_id: outletId }),
    select: r => r.data.data ?? [],
  })
  const q = query.trim().toLowerCase()
  const shown = (notifs.data ?? [])
    .filter(n => !onlyOpen || usable(n))
    .filter(n => !q || `${n.source_label} ${n.sender_name ?? ''} ${n.body} ${n.amount}`.toLowerCase().includes(q))
  const refresh = () => { void notifs.refetch(); void bills.refetch() }

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('setMatchQris')} subtitle={t('qmSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {[true, false].map(v => (
            <button key={String(v)} type="button" onClick={() => setOnlyOpen(v)}
              className={`px-3 py-1.5 text-sm rounded-full border ${onlyOpen === v ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
              {v ? t('qmFilterOpen') : t('qmFilterAll')}
            </button>
          ))}
          <TableSearchInput value={query} onChange={setQuery} />
          <Button variant="outline" size="sm" className="ml-auto" onClick={refresh}><RefreshCw size={14} /> {t('actionRefresh')}</Button>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-border bg-card">
            <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">{t('qmStepPickNotif')}</h2>
            {notifs.error ? <QueryErrorState error={notifs.error} onRetry={() => void notifs.refetch()} />
              : notifs.isLoading ? <div className="m-4 h-32 animate-pulse rounded-xl bg-muted" />
              : shown.length === 0 ? <EmptyState title={t('qmNotifications')} description={t('qmNoNotifications')} />
              : (
                <ul className="divide-y divide-border">
                  {shown.map(n => {
                    const s = STATUS[n.status] ?? STATUS.unmatched
                    const active = notif?.id === n.id
                    return (
                      <li key={n.id}>
                        <button type="button" disabled={!usable(n)} data-qris-notif={n.id}
                          onClick={() => setNotif(active ? null : n)}
                          className={`w-full px-4 py-3 text-left transition disabled:cursor-default ${active ? 'bg-primary/10' : usable(n) ? 'hover:bg-muted' : ''}`}>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold tabular-nums">{n.amount ? formatCurrency(n.amount) : '—'}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${s.cls}`}>{t(s.key)}</span>
                            <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(n.notified_at)}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">{n.source_label}{n.sender_name ? ` · ${n.sender_name}` : ''}</p>
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground" title={t('qmRawText')}>{n.title} — {n.body}</p>
                          {n.note && <p className="mt-1 text-xs italic text-muted-foreground">{n.note}</p>}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            {canMatch && <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">{t('qmOnlyUnused')}</p>}
          </section>

          <section className="rounded-2xl border border-border bg-card">
            <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">{t('qmStepPickBill')}</h2>
            {bills.error ? <QueryErrorState error={bills.error} onRetry={() => void bills.refetch()} />
              : bills.isLoading ? <div className="m-4 h-32 animate-pulse rounded-xl bg-muted" />
              : (bills.data ?? []).length === 0 ? <EmptyState title={t('qmPendingBills')} description={t('qmNoPendingBills')} />
              : (
                <ul className="divide-y divide-border">
                  {(bills.data ?? []).map(b => {
                    const same = notif && notif.amount === b.amount
                    return (
                      <li key={b.payment_order_id} className={`flex items-center gap-3 px-4 py-3 ${same ? 'bg-green-500/5' : ''}`}>
                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-sm font-semibold">{b.bill_number}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatDateTime(b.created_at)}
                            {b.expired && <span className="ml-2 text-orange-700">{t('qmExpired')}</span>}
                            {notif && !same && <span className="ml-2 text-destructive">{t('qmAmountDiffers')}</span>}
                          </p>
                          {!b.transaction_id && <p className="text-xs text-destructive">{t('qmBillNotLinked')}</p>}
                        </div>
                        <span className="font-semibold tabular-nums">{formatCurrency(b.amount)}</span>
                        {canMatch && (
                          <Button size="sm" disabled={!notif || !b.transaction_id} onClick={() => setBill(b)}>{t('qrisSettle')}</Button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            {notif && <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">{t('qmSelectedWillSettle')}</p>}
          </section>
        </div>
      </div>
      {notif && bill && (
        <ConfirmMatchModal notif={notif} bill={bill} onClose={() => setBill(null)}
          onDone={() => {
            setBill(null); setNotif(null)
            void qc.invalidateQueries({ queryKey: ['qris-notifications'] })
            void qc.invalidateQueries({ queryKey: ['qris-pending-bills'] })
          }} />
      )}
    </div>
  )
}

function ConfirmMatchModal({ notif, bill, onClose, onDone }: {
  notif: QrisNotification; bill: PendingQrisBill; onClose: () => void; onDone: () => void
}) {
  const [note, setNote] = useState('')
  const mismatch = notif.amount !== bill.amount
  const match = useMutation({
    mutationFn: () => matchQrisNotification(notif.id, { transaction_id: bill.transaction_id!, force: mismatch, note: note.trim() || undefined }),
    onSuccess: () => { toast.success(t('qmMarkedPaid', { bill: bill.bill_number })); onDone() },
    onError: e => toast.error(getErrorMessage(e) || t('qmMatchFailed')),
  })
  return (
    <Modal open onClose={onClose} title={t('qrisSettleTitle')} size="sm">
      <div className="space-y-3 text-sm">
        <p>{t('qrisBillLine', { bill: bill.bill_number, amount: formatCurrency(bill.amount) })}</p>
        <p className="text-muted-foreground">{t('qmIncomingAmount', { amount: formatCurrency(notif.amount) })} · {notif.source_label}{notif.sender_name ? ` (${notif.sender_name})` : ''}</p>
        {mismatch && <p className="rounded-xl bg-destructive/10 px-3 py-2 text-destructive">{t('qrisAmountMismatch')}</p>}
        <label className="block text-xs font-semibold text-muted-foreground">{t('qmNote')}
          <input value={note} onChange={e => setNote(e.target.value)} maxLength={200}
            className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary" />
        </label>
        <div className="flex gap-2 pt-1">
          <Button variant="outline" className="flex-1" onClick={onClose}>{t('actionCancel')}</Button>
          <Button variant={mismatch ? 'destructive' : 'default'} className="flex-1" disabled={match.isPending} onClick={() => match.mutate()}>
            {mismatch ? t('qrisSettleAnyway') : t('qrisSettle')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
