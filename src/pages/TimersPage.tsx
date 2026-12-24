import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import { getOpenTimers, getTimerHistory, pauseTimer, resumeTimer, stopTimer, type TimerSession } from '@/api/timers'
import { useAuthStore } from '@/store/authStore'
import { useOutletStore } from '@/store/outletStore'
import { formatCurrency, getErrorMessage, toTitleCase } from '@/lib/utils'
import { activeLocale, t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const dur = (m: number) => `${Math.floor(m / 60)}j ${m % 60}m`

/** Timer Berjalan & Riwayat — padanan layar Timer di aplikasi. Jeda, lanjut,
 *  dan hentikan bersyarat pada status di server (perangkat lain yang lebih
 *  dulu menghentikan membuat permintaan ini ditolak, bukan dobel). Tagihan
 *  timer tetap diselesaikan dari kasir. */
export default function TimersPage() {
  const outletId = useOutletStore(s => s.selected?.id)
  const isOwner = (useAuthStore(s => s.user?.role?.code) ?? '').toUpperCase() === 'OWNER'
  const qc = useQueryClient()
  const locale = activeLocale()
  const [tab, setTab] = useState<'open' | 'history'>('open')
  const range = useMemo(() => { const to = new Date(); const from = new Date(); from.setDate(from.getDate() - 7); return { start_date: ymd(from), end_date: ymd(to) } }, [])
  const open = useQuery({ queryKey: ['timers-open', outletId ?? null], queryFn: () => getOpenTimers(outletId), refetchInterval: 15_000, enabled: tab === 'open' })
  const history = useQuery({ queryKey: ['timers-history', outletId ?? null], queryFn: () => getTimerHistory({ outlet_id: outletId, ...range, limit: 100 }), enabled: tab === 'history' && isOwner })
  const act = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => toast.success(t('saved')),
    onError: e => toast.error(getErrorMessage(e)),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['timers-open'] }),
  })
  const name = (s: TimerSession) => [s.table_number && t('kdsTable', { n: s.table_number }), toTitleCase(s.product?.name), s.label].filter(Boolean).join(' · ')
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('tmTitle')} subtitle={t('tmHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="flex gap-2">
          {(['open', ...(isOwner ? ['history'] as const : [])] as const).map(k => (
            <button key={k} type="button" onClick={() => setTab(k)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${tab === k ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
              {k === 'open' ? t('tmOpen') : t('tmHistory')}
            </button>
          ))}
        </div>
        {tab === 'open' ? (
          <DataTable<TimerSession> framed
            loading={open.isLoading} error={open.isError} onRetry={() => void open.refetch()} data={open.data ?? []} emptyMessage={t('tmEmpty')}
            columns={[
              { key: 'name', label: t('tmUnit'), render: s => name(s) },
              { key: 'status', label: t('gmStatus'), render: s => t(s.paused_at ? 'tmPaused' : s.status === 'REQUESTED' ? 'tmRequested' : 'tmRunning') },
              { key: 'time', label: t('tmElapsed'), render: s => `${dur(s.elapsed_minutes)}${s.remaining_minutes != null ? ` · ${t('tmLeft', { t: dur(s.remaining_minutes) })}` : ''}${s.overtime_minutes > 0 ? ` · +${dur(s.overtime_minutes)}` : ''}` },
              { key: 'amount', label: t('tmAmount'), render: s => formatCurrency(s.amount_due || s.amount) },
              { key: 'act', label: '', render: s => (
                <div className="flex gap-1">
                  {s.status === 'RUNNING' && !s.paused_at && <button type="button" className="rounded-lg border border-border px-2 py-1 text-xs font-semibold" disabled={act.isPending} onClick={() => act.mutate(() => pauseTimer(s.id))}>{t('tmPause')}</button>}
                  {s.status === 'RUNNING' && s.paused_at && <button type="button" className="rounded-lg border border-border px-2 py-1 text-xs font-semibold" disabled={act.isPending} onClick={() => act.mutate(() => resumeTimer(s.id))}>{t('tmResume')}</button>}
                  {s.status === 'RUNNING' && (
                    <button type="button" className="rounded-lg border border-border px-2 py-1 text-xs font-semibold text-red-600" disabled={act.isPending}
                      onClick={async () => { if (await confirmDialog(t('tmStopConfirm'), { confirmLabel: t('tmStop'), danger: true })) act.mutate(() => stopTimer(s.id)) }}>{t('tmStop')}</button>
                  )}
                </div>
              ) },
            ]}
          />
        ) : (
          <DataTable<TimerSession> framed
            loading={history.isLoading} error={history.isError} onRetry={() => void history.refetch()} data={history.data ?? []} emptyMessage={t('tmEmpty')}
            columns={[
              { key: 'name', label: t('tmUnit'), render: s => name(s) },
              { key: 'start', label: t('tmStarted'), render: s => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(s.started_at)) },
              { key: 'dur', label: t('tmElapsed'), render: s => dur(s.elapsed_minutes) },
              { key: 'amount', label: t('tmAmount'), render: s => formatCurrency(s.amount) },
            ]}
          />
        )}
      </div>
    </div>
  )
}
