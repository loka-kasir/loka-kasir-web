import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import NumericInput from '@/components/ui/NumericInput'
import { DataTable } from '@/components/ui/Table'
import { getCoachRecap, getSessionRates, saveSessionRates, type CoachRecapRow, type SessionRate, type SessionRates } from '@/api/gym'
import { useAuthStore } from '@/store/authStore'
import { t } from '@/lib/i18n'
import { formatCurrency, getErrorMessage, toTitleCase } from '@/lib/utils'
import { inputCls, primaryBtn, ymd } from './gymShared'

/** Rekap coach (pertemuan, murid, kelas, honor) dan tarif honor per paket &
 *  per kelas — padanan Rekap Coach dan Tarif honor di aplikasi kasir. */
export default function GymCoachesPage() {
  const now = new Date()
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
  const range = useMemo(() => {
    const [y, m] = month.split('-').map(Number)
    return { from: ymd(new Date(y, m - 1, 1)), to: ymd(new Date(y, m, 1)) }
  }, [month])
  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['gym-coach-recap', range.from],
    queryFn: () => getCoachRecap(range.from, range.to),
  })
  const isOwner = (useAuthStore(s => s.user?.role?.code) ?? '').toUpperCase() === 'OWNER'

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('gmCoaches')} subtitle={t('gmCoachesHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-6">
        <input type="month" className={`${inputCls} max-w-xs`} value={month} onChange={e => setMonth(e.target.value)} />
        <DataTable<CoachRecapRow>
          loading={isLoading} error={isError} onRetry={() => void refetch()}
          data={data} emptyMessage={t('gmNoCoaches')}
          columns={[
            { key: 'name', label: t('gmCoach'), render: r => toTitleCase(r.coach_name) },
            { key: 'sessions', label: t('gmSessions'), render: r => r.sessions },
            { key: 'students', label: t('gmStudentsCol'), render: r => `${r.students} (${t('gmActiveN', { n: r.active_students })})` },
            { key: 'classes', label: t('gmClasses'), render: r => r.class_sessions > 0 ? `${r.class_sessions} · ${t('gmAttendees', { n: r.class_attendees })}` : '–' },
            { key: 'honor', label: t('gmHonor'), render: r => r.honor != null ? formatCurrency(r.honor) : '–' },
          ]}
        />
        {isOwner && <SessionRatesEditor />}
      </div>
    </div>
  )
}

/** Tarif honor coach per paket private (per pertemuan atau per murid hadir)
 *  dan per kelas terjadwal (PUT /payroll/session-rates mengganti seluruh
 *  daftar; hanya pemilik). */
function SessionRatesEditor() {
  const { data } = useQuery({ queryKey: ['payroll-session-rates'], queryFn: getSessionRates })
  return data ? <RatesForm data={data} /> : null
}

function RatesForm({ data }: { data: SessionRates }) {
  const qc = useQueryClient()
  const [rates, setRates] = useState<SessionRate[]>(data.rates)
  const save = useMutation({
    mutationFn: () => saveSessionRates(rates.filter(r => r.rate > 0)),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['payroll-session-rates'] }); void qc.invalidateQueries({ queryKey: ['gym-coach-recap'] }); toast.success(t('saved')) },
    onError: e => toast.error(getErrorMessage(e)),
  })
  const rateOf = (type: SessionRate['target_type'], id: string) => rates.find(r => r.target_type === type && r.target_id === id)
  const set = (type: SessionRate['target_type'], id: string, patch: Partial<SessionRate>) => setRates(rs => {
    const cur = rs.find(r => r.target_type === type && r.target_id === id)
    const base: SessionRate = cur ?? { target_type: type, target_id: id, rate: 0, rate_basis: 'MEETING', meeting_minutes: 60, late_penalty: 0, late_after_minutes: 0 }
    return [...rs.filter(r => r !== cur), { ...base, ...patch }]
  })
  const row = (type: SessionRate['target_type'], o: { id: string; name: string }) => {
    const r = rateOf(type, o.id)
    return (
      <div key={`${type}-${o.id}`} className="grid gap-2 border-b border-border py-2 md:grid-cols-[1fr_160px_160px_160px] md:items-center">
        <p className="text-sm font-medium">{toTitleCase(o.name)}</p>
        <NumericInput type="number" min={0} className={inputCls} placeholder={t('gmRate')} value={r?.rate ?? 0}
          onChange={e => set(type, o.id, { rate: Number(e.target.value) })} />
        {type === 'ACCESS' ? (
          <select className={inputCls} value={r?.rate_basis ?? 'MEETING'} title={t('gmRateBasis')} data-rate-basis
            onChange={e => set(type, o.id, { rate_basis: e.target.value as 'MEETING' | 'STUDENT' })}>
            <option value="MEETING">{t('gmRateBasisMeeting')}</option>
            <option value="STUDENT">{t('gmRateBasisStudent')}</option>
          </select>
        ) : (
          <NumericInput type="number" min={0} className={inputCls} value={r?.late_penalty ?? 0} title={t('gmLatePenalty')}
            onChange={e => set(type, o.id, { late_penalty: Number(e.target.value) })} />
        )}
        {type === 'CLASS' ? (
          <NumericInput type="number" min={0} className={inputCls} value={r?.late_after_minutes ?? 0} title={t('gmLateAfter')}
            onChange={e => set(type, o.id, { late_after_minutes: Number(e.target.value) })} />
        ) : (r?.rate_basis ?? 'MEETING') === 'MEETING' ? (
          <NumericInput type="number" min={1} className={inputCls} value={r?.meeting_minutes ?? 60} title={t('gmMeetingMinutes')}
            onChange={e => set(type, o.id, { meeting_minutes: Number(e.target.value) })} />
        ) : <span />}
      </div>
    )
  }
  return (
    <section className="rounded-xl border border-border bg-card p-4 space-y-3" data-session-rates>
      <div>
        <p className="font-semibold">{t('gmRatesTitle')}</p>
        <p className="text-xs text-muted-foreground">{t('gmRatesHint')}</p>
      </div>
      {data.accesses.length > 0 && (
        <div className="hidden gap-2 text-xs font-semibold uppercase text-muted-foreground md:grid md:grid-cols-[1fr_160px_160px_160px]">
          <span>{t('gmRatesPackages')}</span><span>{t('gmRate')}</span><span>{t('gmRateBasis')}</span><span>{t('gmMeetingMinutes')}</span>
        </div>
      )}
      {data.accesses.map(o => row('ACCESS', o))}
      {data.classes.length > 0 && (
        <div className="hidden gap-2 pt-2 text-xs font-semibold uppercase text-muted-foreground md:grid md:grid-cols-[1fr_160px_160px_160px]">
          <span>{t('gmRatesClasses')}</span><span>{t('gmRate')}</span><span>{t('gmLatePenalty')}</span><span>{t('gmLateAfter')}</span>
        </div>
      )}
      {data.classes.map(o => row('CLASS', o))}
      <button type="button" className={primaryBtn} disabled={save.isPending} onClick={() => save.mutate()}>{t('actionSave')}</button>
    </section>
  )
}
