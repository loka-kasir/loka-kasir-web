import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import toast from 'react-hot-toast'
import { ArrowLeft, CalendarClock, NoteEdit as NotebookPen, Pause, Plus, Trash as Trash2, UserCheck } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import Form from '@/components/ui/Form'
import NumericInput from '@/components/ui/NumericInput'
import { getEmployees } from '@/api/employees'
import {
  addGymPeriod, CLASS_BACKDATE_DAYS, endGymFreeze, freezeGymMember, getGymCard, getGymCheckIns, getGymMember, privateScheduleLines,
  setGymCheckInNote, setGymCoach, setGymPrivateSlots, voidGymPeriod, weekdayShort, minuteLabel,
  type CheckInRow, type MemberAccess, type MemberCard, type PrivateSlot,
} from '@/api/gym'
import { usePermissions, PERMS } from '@/hooks/usePermissions'
import { activeLocale, t } from '@/lib/i18n'
import { askText, confirmDialog } from '@/lib/confirm'
import { formatCurrency, getErrorMessage, toTitleCase } from '@/lib/utils'
import { MemberStatusBadge } from './MemberStatusBadge'
import { inputCls, membersTitle, outlineBtn, primaryBtn, useIsSwim, ymd, ymdLabel } from './gymShared'

const card = 'rounded-xl border border-border bg-card p-4'

type Dialog =
  | { kind: 'coach'; access: MemberAccess }
  | { kind: 'schedule'; access: MemberAccess }
  | { kind: 'freeze'; access: MemberAccess }
  | { kind: 'days'; access: MemberAccess }
  | { kind: 'note'; row: CheckInRow }
  | { kind: 'card' }
  | null

/** Detail satu member/murid — padanan layar detail member di aplikasi kasir. */
export default function GymMemberDetailPage() {
  const { id = '' } = useParams()
  const swim = useIsSwim()
  const locale = activeLocale()
  const qc = useQueryClient()
  const { can } = usePermissions()
  const canManage = can(PERMS.MEMBER_MANAGE)
  const [dialog, setDialog] = useState<Dialog>(null)

  const { data: m, isLoading } = useQuery({ queryKey: ['gym-member', id], queryFn: () => getGymMember(id), enabled: !!id })
  const range = useMemo(() => {
    const to = new Date(); to.setDate(to.getDate() + 1)
    const from = new Date(); from.setDate(from.getDate() - 120)
    return { from: ymd(from), to: ymd(to) }
  }, [])
  const { data: lessons } = useQuery({
    queryKey: ['gym-member-checkins', id, range.from],
    queryFn: () => getGymCheckIns({ customer_id: id, ...range, limit: 100 }),
    enabled: !!id,
  })
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['gym-member', id] })
    void qc.invalidateQueries({ queryKey: ['gym-member-checkins', id] })
    void qc.invalidateQueries({ queryKey: ['gym-members'] })
  }
  const run = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => { refresh(); toast.success(t('saved')); setDialog(null) },
    onError: e => toast.error(getErrorMessage(e)),
  })

  if (isLoading || !m) {
    return <div className="flex flex-col h-full"><Header title={membersTitle(swim)} /><p className="p-6 text-sm text-muted-foreground">{t('loading')}</p></div>
  }
  const slotsFor = (accessId: string) => (m.private_slots ?? []).filter(s => s.access_id === accessId)

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={toTitleCase(m.name)} subtitle={m.phone ?? membersTitle(swim)} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <Link to="/gym/members" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />{membersTitle(swim)}
        </Link>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <section className={`${card} space-y-2`}>
            <p className="text-lg font-semibold">{toTitleCase(m.name)}</p>
            {m.phone && <p className="text-sm text-muted-foreground">{m.phone}</p>}
            <p className="text-sm">{t('gmVisitsThisMonth', { n: m.visits_this_month })}</p>
            {m.card_code && <p className="text-xs text-muted-foreground">{t('gmCardCode')}: <span className="font-mono">{m.card_code}</span></p>}
            <button type="button" className={outlineBtn} onClick={() => setDialog({ kind: 'card' })}>{t('gmMemberCard')}</button>
          </section>

          <div className="space-y-4">
            {m.accesses.length === 0 && <section className={card}><p className="text-sm text-muted-foreground">{t('gmNoPackage')}</p></section>}
            {m.accesses.map(a => (
              <section key={a.access_id} className={`${card} space-y-2`} data-gym-access={a.access_id}>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{toTitleCase(a.access_name)}</p>
                  <MemberStatusBadge status={a.status} />
                </div>
                <p className="text-sm">
                  {t('gmActiveUntil')}: {ymdLabel(a.active_until, locale)}
                  {a.days_left > 0 ? ` · ${t('gmDaysLeft', { n: a.days_left })}` : ''}
                  {a.visits_allowed > 0 ? ` · ${t('gmVisitsUsed', { used: a.visits_used, total: a.visits_allowed })}` : ''}
                </p>
                {a.coach_name && <p className="flex items-center gap-1 text-sm text-primary"><UserCheck className="size-4" />{toTitleCase(a.coach_name)}</p>}
                {privateScheduleLines(slotsFor(a.access_id), locale).map(line => (
                  <p key={line} className="flex items-center gap-1 text-xs text-muted-foreground" data-private-line><CalendarClock className="size-3.5" />{line}</p>
                ))}
                {canManage && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {a.status === 'ACTIVE' && <button type="button" className={outlineBtn} onClick={() => setDialog({ kind: 'freeze', access: a })}><Pause className="size-3.5" />{t('gmFreeze')}</button>}
                    <button type="button" className={outlineBtn} onClick={() => setDialog({ kind: 'days', access: a })}><Plus className="size-3.5" />{t('gmAddDays')}</button>
                    <button type="button" className={outlineBtn} onClick={() => setDialog({ kind: 'coach', access: a })}><UserCheck className="size-3.5" />{a.coach_id ? t('gmChangeCoach') : t('gmSetCoach')}</button>
                    {(a.coach_id || slotsFor(a.access_id).length > 0) && (
                      <button type="button" className={outlineBtn} data-private-edit onClick={() => setDialog({ kind: 'schedule', access: a })}><CalendarClock className="size-3.5" />{t('gmPrivateEdit')}</button>
                    )}
                  </div>
                )}
              </section>
            ))}

            {m.freezes.length > 0 && (
              <section className={`${card} space-y-2`}>
                <p className="font-semibold">{t('gmFreezes')}</p>
                {m.freezes.map(f => (
                  <div key={f.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>{ymdLabel(f.start_date, locale)} – {ymdLabel(f.end_date, locale)}</span>
                    {canManage && f.end_date >= ymd(new Date()) && (
                      <button type="button" className={outlineBtn} onClick={() => run.mutate(() => endGymFreeze(f.id))}>{t('gmEndFreeze')}</button>
                    )}
                  </div>
                ))}
              </section>
            )}

            <section className={`${card} space-y-2`}>
              <p className="font-semibold">{t('gmPackageHistory')}</p>
              {m.periods.length === 0 && <p className="text-sm text-muted-foreground">–</p>}
              {m.periods.map(p => (
                <div key={p.id} className={`flex items-start justify-between gap-2 text-sm ${p.voided_at ? 'opacity-50 line-through' : ''}`}>
                  <div>
                    <p className="font-medium">{toTitleCase(p.package_name)}</p>
                    <p className="text-xs text-muted-foreground">
                      {ymdLabel(p.start_date, locale)} – {ymdLabel(p.end_date, locale)} · {t('gmDays', { n: p.days })}
                      {p.visits_allowed > 0 ? ` · ${t('gmVisitsUsed', { used: p.visits_used, total: p.visits_allowed })}` : ''}
                      {p.price > 0 ? ` · ${formatCurrency(p.price)}` : ''}{p.bill_number ? ` · ${p.bill_number}` : ''}
                      {p.coach_name ? ` · ${toTitleCase(p.coach_name)}` : ''}
                    </p>
                  </div>
                  {canManage && !p.voided_at && (
                    <button type="button" aria-label={t('gmVoidPeriod')} className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                      onClick={async () => {
                        const reason = await askText(t('gmVoidReason'), { confirmLabel: t('gmVoidPeriod'), cancelLabel: t('bmCancelKeep'), danger: true })
                        if (reason) run.mutate(() => voidGymPeriod(p.id, reason))
                      }}>
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              ))}
            </section>

            <section className={`${card} space-y-2`}>
              <p className="font-semibold">{t('gmLessonHistory')}</p>
              {(lessons?.items ?? []).filter(r => r.counted).length === 0 && <p className="text-sm text-muted-foreground">–</p>}
              {(lessons?.items ?? []).filter(r => r.counted).map(r => (
                <div key={r.id} className="border-b border-border pb-2 last:border-0" data-lesson={r.id}>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium">{new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(r.checked_in_at))}</span>
                    {canManage && (
                      <button type="button" className={outlineBtn} onClick={() => setDialog({ kind: 'note', row: r })}>
                        <NotebookPen className="size-3.5" />{r.coach_note ? t('gmEditNote') : t('gmAddNote')}
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{[r.access_name && toTitleCase(r.access_name), r.coach_name && toTitleCase(r.coach_name)].filter(Boolean).join(' · ')}</p>
                  {r.coach_note && <p className="mt-1 rounded-lg bg-primary/5 px-3 py-2 text-sm whitespace-pre-line">{r.coach_note}</p>}
                </div>
              ))}
            </section>
          </div>
        </div>
      </div>

      {dialog?.kind === 'coach' && (
        <CoachDialog access={dialog.access} busy={run.isPending} onClose={() => setDialog(null)}
          onSave={coachId => run.mutate(() => setGymCoach(id, dialog.access.access_id, coachId))} />
      )}
      {dialog?.kind === 'schedule' && (
        <PrivateScheduleDialog access={dialog.access} initial={slotsFor(dialog.access.access_id)} busy={run.isPending}
          onClose={() => setDialog(null)} onSave={slots => run.mutate(() => setGymPrivateSlots(id, dialog.access.access_id, slots))} />
      )}
      {dialog?.kind === 'freeze' && (
        <FreezeDialog access={dialog.access} busy={run.isPending} onClose={() => setDialog(null)}
          onSave={body => run.mutate(() => freezeGymMember(id, { access_id: dialog.access.access_id, ...body }))} />
      )}
      {dialog?.kind === 'days' && (
        <AddDaysDialog access={dialog.access} busy={run.isPending} onClose={() => setDialog(null)}
          onSave={body => run.mutate(() => addGymPeriod(id, { access_id: dialog.access.access_id, coach_id: dialog.access.coach_id, ...body }))} />
      )}
      {dialog?.kind === 'note' && (
        <NoteDialog row={dialog.row} busy={run.isPending} onClose={() => setDialog(null)}
          onSave={note => run.mutate(() => setGymCheckInNote(dialog.row.id, note))} />
      )}
      {dialog?.kind === 'card' && <CardDialog customerId={id} canRotate={canManage} onClose={() => setDialog(null)} />}
    </div>
  )
}

function CoachDialog({ access, busy, onClose, onSave }: {
  access: MemberAccess; busy: boolean; onClose: () => void; onSave: (coachId: string | null) => void
}) {
  const { data: employees = [] } = useQuery({
    queryKey: ['employees-active'],
    queryFn: () => getEmployees({ limit: 200 }).then(r => (r.data.data ?? []).filter(e => e.is_active)),
  })
  const [coach, setCoach] = useState(access.coach_id ?? '')
  return (
    <Modal open onClose={onClose} title={`${t('gmCoach')} · ${toTitleCase(access.access_name)}`} size="sm">
      <Form onSubmit={e => { e.preventDefault(); onSave(coach || null) }} className="space-y-4">
        <p className="text-sm text-muted-foreground">{t('gmCoachHint')}</p>
        <select className={inputCls} value={coach} onChange={e => setCoach(e.target.value)}>
          <option value="">{t('gmNoCoach')}</option>
          {employees.map(e => <option key={e.id} value={e.id}>{toTitleCase(e.name)}</option>)}
        </select>
        <button type="submit" className={`${primaryBtn} w-full`} disabled={busy}>{t('actionSave')}</button>
      </Form>
    </Modal>
  )
}

interface ScheduleRow { days: number[]; start: number; duration: number }

/** Jadwal sesi private mingguan — sama dengan dialog Atur jadwal di aplikasi. */
export function PrivateScheduleDialog({ access, initial, busy, onClose, onSave }: {
  access: MemberAccess; initial: PrivateSlot[]; busy: boolean; onClose: () => void
  onSave: (slots: Omit<PrivateSlot, 'access_id'>[]) => void
}) {
  const locale = activeLocale()
  const [rows, setRows] = useState<ScheduleRow[]>(() => {
    const out: ScheduleRow[] = []
    for (const s of initial) {
      const row = out.find(r => r.start === s.start_minute && r.duration === s.duration_minutes)
      if (row) row.days.push(s.weekday)
      else out.push({ days: [s.weekday], start: s.start_minute, duration: s.duration_minutes })
    }
    return out.length ? out : [{ days: [], start: 16 * 60, duration: 60 }]
  })
  const update = (i: number, patch: Partial<ScheduleRow>) => setRows(rs => rs.map((r, j) => j === i ? { ...r, ...patch } : r))
  const result = rows.flatMap(r => [...r.days].sort((a, b) => a - b).map(d => ({ weekday: d, start_minute: r.start, duration_minutes: r.duration })))
  return (
    <Modal open onClose={onClose} title={`${t('gmPrivateSchedule')} · ${toTitleCase(access.access_name)}`}>
      <Form onSubmit={e => { e.preventDefault(); onSave(result) }} className="space-y-4">
        <p className="text-sm text-muted-foreground">{t('gmPrivateHint')}</p>
        {rows.map((r, i) => (
          <div key={i} className="space-y-3 rounded-lg border border-border p-3" data-private-row={i}>
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7].map(d => (
                <button key={d} type="button" data-private-day={`${i}-${d}`}
                  onClick={() => update(i, { days: r.days.includes(d) ? r.days.filter(x => x !== d) : [...r.days, d] })}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${r.days.includes(d) ? 'border-primary bg-primary/10 text-primary' : 'border-border'}`}>
                  {weekdayShort(d, locale)}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs font-semibold text-muted-foreground">
                {t('gmPrivateStart')}
                <input type="time" step={300} className={`${inputCls} mt-1`} value={minuteLabel(r.start).replace('.', ':')}
                  onChange={e => { const [h, mm] = e.target.value.split(':').map(Number); if (Number.isFinite(h)) update(i, { start: h * 60 + (mm || 0) }) }} />
              </label>
              <div className="flex gap-1.5">
                {[...new Set([45, 60, 90, r.duration])].sort((a, b) => a - b).map(d => (
                  <button key={d} type="button" onClick={() => update(i, { duration: d })}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${r.duration === d ? 'border-primary bg-primary/10 text-primary' : 'border-border'}`}>
                    {t('gmMinutes', { n: d })}
                  </button>
                ))}
              </div>
              {rows.length > 1 && (
                <button type="button" aria-label={t('actionDelete')} className="ml-auto rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                  onClick={() => setRows(rs => rs.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>
              )}
            </div>
          </div>
        ))}
        <button type="button" className={outlineBtn} onClick={() => setRows(rs => [...rs, { days: [], start: 16 * 60, duration: 60 }])}>
          <Plus className="size-3.5" />{t('gmPrivateAddRow')}
        </button>
        <button type="submit" className={`${primaryBtn} w-full`} disabled={busy}>{t('actionSave')}</button>
      </Form>
    </Modal>
  )
}

function FreezeDialog({ access, busy, onClose, onSave }: {
  access: MemberAccess; busy: boolean; onClose: () => void
  onSave: (body: { start_date: string; end_date: string; note: string | null }) => void
}) {
  const today = ymd(new Date())
  const [start, setStart] = useState(today)
  const [end, setEnd] = useState(today)
  const [note, setNote] = useState('')
  return (
    <Modal open onClose={onClose} title={`${t('gmFreeze')} · ${toTitleCase(access.access_name)}`} size="sm">
      <Form onSubmit={e => { e.preventDefault(); onSave({ start_date: start, end_date: end, note: note.trim() || null }) }} className="space-y-3">
        <p className="text-sm text-muted-foreground">{t('gmFreezeHint')}</p>
        <div className="grid grid-cols-2 gap-3">
          <input type="date" className={inputCls} value={start} onChange={e => setStart(e.target.value)} />
          <input type="date" className={inputCls} value={end} min={start} onChange={e => setEnd(e.target.value)} />
        </div>
        <input className={inputCls} placeholder={t('gmNoteOptional')} value={note} onChange={e => setNote(e.target.value)} />
        <button type="submit" className={`${primaryBtn} w-full`} disabled={busy || end < start}>{t('actionSave')}</button>
      </Form>
    </Modal>
  )
}

function AddDaysDialog({ access, busy, onClose, onSave }: {
  access: MemberAccess; busy: boolean; onClose: () => void
  onSave: (body: { days: number; visits: number; note: string | null; start_date?: string }) => void
}) {
  const [days, setDays] = useState(30)
  const [visits, setVisits] = useState(access.visits_allowed > 0 ? access.visits_allowed : 0)
  const [note, setNote] = useState('')
  const today = new Date()
  const oldest = new Date(); oldest.setDate(oldest.getDate() - CLASS_BACKDATE_DAYS)
  const [start, setStart] = useState(ymd(today))
  const validStart = start >= ymd(oldest) && start <= ymd(today)
  return (
    <Modal open onClose={onClose} title={`${t('gmAddDays')} · ${toTitleCase(access.access_name)}`} size="sm">
      <Form onSubmit={e => { e.preventDefault(); onSave({ days, visits, note: note.trim() || null, ...(start < ymd(today) ? { start_date: start } : {}) }) }} className="space-y-3">
        <p className="text-sm text-muted-foreground">{t('gmAddDaysHint')}</p>
        <div className="flex flex-wrap gap-1.5">
          {[7, 14, 30, 90].map(d => (
            <button key={d} type="button" onClick={() => setDays(d)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${days === d ? 'border-primary bg-primary/10 text-primary' : 'border-border'}`}>
              {t('gmDays', { n: d })}
            </button>
          ))}
        </div>
        <label className="block text-xs font-semibold text-muted-foreground">{t('gmDaysLabel')}
          <NumericInput type="number" min={1} max={3660} className={`${inputCls} mt-1`} value={days} onChange={e => setDays(Number(e.target.value))} />
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">{t('gmVisitsLabel')}
          <NumericInput type="number" min={0} className={`${inputCls} mt-1`} value={visits} onChange={e => setVisits(Number(e.target.value))} />
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">{t('gmStartDate')}
          <input type="date" className={`${inputCls} mt-1`} min={ymd(oldest)} max={ymd(today)} value={start} onChange={e => setStart(e.target.value)} />
          <span className="mt-1 block font-normal">{t('gmStartDateHint')}</span>
        </label>
        <input className={inputCls} placeholder={t('gmNoteOptional')} value={note} onChange={e => setNote(e.target.value)} />
        <button type="submit" className={`${primaryBtn} w-full`} disabled={busy || !validStart || !(days >= 1 && days <= 3660)}>{t('actionSave')}</button>
      </Form>
    </Modal>
  )
}

function NoteDialog({ row, busy, onClose, onSave }: {
  row: CheckInRow; busy: boolean; onClose: () => void; onSave: (note: string) => void
}) {
  const [note, setNote] = useState(row.coach_note ?? '')
  return (
    <Modal open onClose={onClose} title={t('gmNoteTitle', { name: toTitleCase(row.name) })} size="sm">
      <Form onSubmit={e => { e.preventDefault(); onSave(note.trim()) }} className="space-y-3">
        <p className="text-sm text-muted-foreground">{t('gmNoteHint')}</p>
        <textarea className={inputCls} rows={4} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} />
        <button type="submit" className={`${primaryBtn} w-full`} disabled={busy}>{t('actionSave')}</button>
      </Form>
    </Modal>
  )
}

function CardDialog({ customerId, canRotate, onClose }: { customerId: string; canRotate: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const { data: memberCard } = useQuery({ queryKey: ['gym-card', customerId], queryFn: () => getGymCard(customerId) })
  const [qr, setQr] = useState('')
  useEffect(() => {
    if (memberCard?.card_qr) void QRCode.toDataURL(memberCard.card_qr, { margin: 1, width: 240 }).then(setQr)
  }, [memberCard?.card_qr])
  const rotate = useMutation({
    mutationFn: () => getGymCard(customerId, true),
    onSuccess: (c: MemberCard) => { qc.setQueryData(['gym-card', customerId], c); toast.success(t('gmCardRotated')) },
    onError: e => toast.error(getErrorMessage(e)),
  })
  return (
    <Modal open onClose={onClose} title={t('gmMemberCard')} size="sm">
      <div className="space-y-3 text-center">
        {qr ? <img src={qr} alt="" className="mx-auto size-48" /> : <div className="mx-auto size-48 animate-pulse rounded bg-muted" />}
        <p className="font-mono text-sm">{memberCard?.card_code}</p>
        <p className="text-xs text-muted-foreground">{t('gmCardHint')}</p>
        {memberCard?.web_url && (
          <a href={memberCard.web_url} target="_blank" rel="noreferrer" className={`${outlineBtn} w-full`}>{t('gmOpenMemberPage')}</a>
        )}
        {canRotate && (
          <button type="button" className={`${outlineBtn} w-full text-red-600`} disabled={rotate.isPending}
            onClick={async () => { if (await confirmDialog(t('gmRotateConfirm'), { confirmLabel: t('gmRotateCard'), danger: true })) rotate.mutate() }}>{t('gmRotateCard')}</button>
        )}
      </div>
    </Modal>
  )
}
