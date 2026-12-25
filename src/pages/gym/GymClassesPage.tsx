import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { ChevronLeft, ChevronRight, External as ExternalLink, Plus, Trash as Trash2 } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import Form from '@/components/ui/Form'
import NumericInput from '@/components/ui/NumericInput'
import { DataTable } from '@/components/ui/Table'
import { getEmployees } from '@/api/employees'
import {
  cancelClassSession, CLASS_BACKDATE_DAYS, cleanupClassSessions, deleteClassSession, deleteClassTemplate, generateClassSessions, getClassCleanup,
  getClassSessions, getClassTemplates, getGymPlans, minuteLabel, saveClassTemplate, setClassSessionLocation, weekdayShort, type ClassCleanup, type GymClassSession, type GymClassTemplate, type GymClassTemplateInput,
} from '@/api/gym'
import { usePermissions, PERMS } from '@/hooks/usePermissions'
import { activeLocale, t } from '@/lib/i18n'
import { askText, confirmDialog } from '@/lib/confirm'
import { getErrorMessage, toTitleCase } from '@/lib/utils'
import { inputCls, outlineBtn, primaryBtn, ymd, ymdLabel } from './gymShared'

const PAGE_DAYS = 14

function dayFromToday(offset: number): Date {
  const d = new Date(); d.setDate(d.getDate() + offset)
  return d
}

/** Kelas grup (kelas klub): templat mingguan dan sesi per 14 hari (mundur dan
 *  maju) — padanan layar Kelas & Jadwal di aplikasi kasir. */
export default function GymClassesPage() {
  const qc = useQueryClient()
  const locale = activeLocale()
  const { can } = usePermissions()
  const canManage = can(PERMS.MEMBER_MANAGE)
  const [editing, setEditing] = useState<GymClassTemplate | 'new' | null>(null)
  const [moving, setMoving] = useState<GymClassSession | null>(null)
  const [scheduling, setScheduling] = useState<GymClassTemplate | null>(null)
  const [cleaning, setCleaning] = useState(false)
  // Halaman jadwal: 0 = mulai hari ini, −1 = 14 hari sebelumnya, dst.
  const [page, setPage] = useState(0)
  const range = { from: ymd(dayFromToday(page * PAGE_DAYS)), to: ymd(dayFromToday(page * PAGE_DAYS + PAGE_DAYS - 1)) }
  const templates = useQuery({ queryKey: ['gym-classes'], queryFn: getClassTemplates })
  const sessions = useQuery({ queryKey: ['gym-class-sessions', range.from], queryFn: () => getClassSessions(range.from, range.to) })
  // Server lama belum punya alamat ini: tombolnya tidak ditampilkan.
  const cleanup = useQuery({ queryKey: ['gym-class-cleanup'], queryFn: getClassCleanup, enabled: canManage, retry: false })
  const cleanable = (cleanup.data?.cancelled ?? 0) + (cleanup.data?.deleted_classes ?? 0)
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['gym-class-cleanup'] })
    void qc.invalidateQueries({ queryKey: ['gym-classes'] })
    void qc.invalidateQueries({ queryKey: ['gym-class-sessions'] })
  }
  const run = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: message => { refresh(); toast.success(typeof message === 'string' ? message : t('saved')) },
    onError: e => toast.error(getErrorMessage(e)),
  })

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('gcTitle')} subtitle={t('gcHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-6">
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">{t('gcTemplates')}</p>
            {canManage && <button type="button" className={primaryBtn} onClick={() => setEditing('new')}><Plus className="size-4" />{t('gcAdd')}</button>}
          </div>
          <DataTable<GymClassTemplate> framed
            loading={templates.isLoading} error={templates.isError} onRetry={() => void templates.refetch()}
            data={templates.data ?? []} emptyMessage={t('gcNoTemplates')}
            onRowClick={canManage ? row => setEditing(row) : undefined}
            columns={[
              { key: 'name', label: t('gcName'), render: r => <span className={r.is_active ? '' : 'opacity-50'}>{toTitleCase(r.name)}</span> },
              { key: 'days', label: t('gcDays'), render: r => r.weekdays.map(d => weekdayShort(d, locale)).join(', ') },
              { key: 'time', label: t('gcTime'), render: r => `${minuteLabel(r.start_minute)}–${minuteLabel(r.start_minute + r.duration_minutes)}` },
              { key: 'coach', label: t('gmCoach'), render: r => r.trainer_name ? toTitleCase(r.trainer_name) : '–' },
              { key: 'location', label: t('gcLocation'), render: r => <LocationCell name={r.location} url={r.location_url} /> },
              { key: 'cap', label: t('gcCapacity'), render: r => r.capacity },
              { key: 'actions', label: '', render: r => canManage ? (
                <div className="flex gap-1">
                  <button type="button" className={outlineBtn} onClick={e => { e.stopPropagation(); setScheduling(r) }}>{t('gcGenerate')}</button>
                  <button type="button" aria-label={t('actionDelete')} className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                    onClick={async e => { e.stopPropagation(); if (await confirmDialog(t('gcDeleteConfirm'), { confirmLabel: t('actionDelete'), danger: true })) run.mutate(() => deleteClassTemplate(r.id)) }}><Trash2 className="size-4" /></button>
                </div>
              ) : null },
            ]}
          />
        </section>
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{t('gcSessions')}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {canManage && cleanable > 0 && (
                <button type="button" className={outlineBtn} data-class-cleanup onClick={() => setCleaning(true)}>{t('gcCleanup', { n: cleanable })}</button>
              )}
              {page !== 0 && <button type="button" className={outlineBtn} onClick={() => setPage(0)}>{t('gcToday')}</button>}
              <button type="button" className={outlineBtn} aria-label={t('gcPrevDays')} onClick={() => setPage(p => p - 1)}><ChevronLeft className="size-4" /></button>
              <span className="text-sm font-medium tabular-nums" aria-live="polite">{ymdLabel(range.from, locale)} – {ymdLabel(range.to, locale)}</span>
              <button type="button" className={outlineBtn} aria-label={t('gcNextDays')} onClick={() => setPage(p => p + 1)}><ChevronRight className="size-4" /></button>
            </div>
          </div>
          <DataTable<GymClassSession> framed
            loading={sessions.isLoading} error={sessions.isError} onRetry={() => void sessions.refetch()}
            data={sessions.data ?? []} emptyMessage={t('gcNoSessions')}
            columns={[
              { key: 'date', label: t('gcDate'), render: r => ymdLabel(r.date, locale) },
              { key: 'time', label: t('gcTime'), render: r => `${r.start_time}–${r.end_time}` },
              { key: 'name', label: t('gcName'), render: r => <span className={r.status === 'CANCELLED' ? 'line-through opacity-60' : ''}>{toTitleCase(r.name)}</span> },
              { key: 'coach', label: t('gmCoach'), render: r => r.trainer_name ? toTitleCase(r.trainer_name) : '–' },
              { key: 'location', label: t('gcLocation'), render: r => (
                <LocationCell name={r.location} url={r.location_url} moved={!!(r.session_location || r.session_location_url)} />
              ) },
              { key: 'booked', label: t('gcBooked'), render: r => `${r.booked}/${r.capacity}` },
              { key: 'actions', label: '', render: r => canManage ? (
                <div className="flex flex-wrap items-center gap-1">
                  {r.status === 'CANCELLED' ? <span className="mr-1 text-sm text-muted-foreground">{t('gcCancelled')}</span> : <>
                  <button type="button" className={outlineBtn} onClick={() => setMoving(r)}>{t('gcSessionLocation')}</button>
                  <button type="button" className={`${outlineBtn} text-red-600`} onClick={async () => {
                    const reason = await askText(t('gcCancelReason'), { confirmLabel: t('gcCancel'), cancelLabel: t('bmCancelKeep'), danger: true })
                    if (reason) run.mutate(() => cancelClassSession(r.id, reason))
                  }}>{t('gcCancel')}</button>
                  </>}
                  {/* Yang sudah punya peserta hadir tersimpan untuk rekap. */}
                  {r.attended === 0 && (
                    <button type="button" aria-label={t('gcDeleteSession')} title={t('gcDeleteSession')} data-delete-session={r.id}
                      className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                      onClick={async () => {
                        const body = r.booked > 0 ? t('gcDeleteSessionBooked', { n: r.booked }) : t('gcDeleteSessionConfirm')
                        if (await confirmDialog(body, { confirmLabel: t('actionDelete'), danger: true })) run.mutate(() => deleteClassSession(r.id))
                      }}><Trash2 className="size-4" /></button>
                  )}
                </div>
              ) : r.status === 'CANCELLED' ? t('gcCancelled') : null },
            ]}
          />
        </section>
      </div>
      {scheduling && (
        <ScheduleDialog template={scheduling} busy={run.isPending} onClose={() => setScheduling(null)}
          onSave={(from, weeks) => run.mutate(async () => {
            const n = await generateClassSessions(scheduling.id, from, weeks)
            setScheduling(null)
            return t('gcGenerated', { n })
          })} />
      )}
      {cleaning && cleanup.data && (
        <CleanupDialog found={cleanup.data} busy={run.isPending} onClose={() => setCleaning(false)}
          onSave={pick => run.mutate(async () => {
            const gone = await cleanupClassSessions(pick)
            setCleaning(false)
            return t('gcCleaned', { n: gone.cancelled + gone.deleted_classes })
          })} />
      )}
      {moving && (
        <SessionLocationDialog session={moving} busy={run.isPending} onClose={() => setMoving(null)}
          fallback={templates.data?.find(tp => tp.id === moving.template_id)?.location || t('gcLocationNone')}
          onSave={(name, url) => run.mutate(async () => { await setClassSessionLocation(moving.id, name, url); setMoving(null) })} />
      )}
      {editing && (
        <TemplateDialog template={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
          onSave={(body, id) => run.mutate(async () => { await saveClassTemplate(body, id); setEditing(null) })} busy={run.isPending} />
      )}
    </div>
  )
}

function TemplateDialog({ template, onClose, onSave, busy }: {
  template: GymClassTemplate | null; busy: boolean; onClose: () => void
  onSave: (body: GymClassTemplateInput, id?: string) => void
}) {
  const locale = activeLocale()
  const { data: employees = [] } = useQuery({
    queryKey: ['employees-active'],
    queryFn: () => getEmployees({ limit: 200 }).then(r => (r.data.data ?? []).filter(e => e.is_active)),
  })
  const { data: plans = [] } = useQuery({ queryKey: ['gym-plans'], queryFn: getGymPlans })
  const accesses = [...new Map(plans.map(p => [p.access_id, p.access_name])).entries()]
  const [form, setForm] = useState<GymClassTemplateInput>(() => ({
    outlet_id: template?.outlet_id ?? null, name: template?.name ?? '', description: template?.description ?? null,
    location: template?.location ?? null, location_url: template?.location_url ?? null,
    trainer_id: template?.trainer_id ?? null, access_id: template?.access_id ?? null, capacity: template?.capacity ?? 10,
    duration_minutes: template?.duration_minutes ?? 60, weekdays: template?.weekdays ?? [], start_minute: template?.start_minute ?? 16 * 60,
    cancel_cutoff_hours: template?.cancel_cutoff_hours ?? 2, is_active: template?.is_active ?? true,
  }))
  const set = <K extends keyof GymClassTemplateInput>(k: K, v: GymClassTemplateInput[K]) => setForm(f => ({ ...f, [k]: v }))
  const valid = form.name.trim() && form.weekdays.length > 0 && form.capacity > 0 && form.duration_minutes > 0
  return (
    <Modal open onClose={onClose} title={template ? toTitleCase(template.name) : t('gcAdd')}>
      <Form onSubmit={e => { e.preventDefault(); if (valid) onSave({ ...form, name: form.name.trim(), location: form.location?.trim() ?? '', location_url: form.location_url?.trim() ?? '' }, template?.id) }} className="space-y-3">
        <label className="block text-xs font-semibold text-muted-foreground">{t('gcName')}
          <input className={`${inputCls} mt-1`} value={form.name} onChange={e => set('name', e.target.value)} />
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">{t('gcLocation')}
          <input className={`${inputCls} mt-1`} maxLength={120} value={form.location ?? ''} onChange={e => set('location', e.target.value)} />
          <span className="mt-1 block font-normal">{t('gcLocationHint')}</span>
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">{t('gcLocationUrl')}
          <input className={`${inputCls} mt-1`} type="url" inputMode="url" placeholder="https://maps.app.goo.gl/…"
            value={form.location_url ?? ''} onChange={e => set('location_url', e.target.value)} />
          <span className="mt-1 block font-normal">{t('gcLocationUrlHint')}</span>
        </label>
        <div>
          <p className="mb-1 text-xs font-semibold text-muted-foreground">{t('gcDays')}</p>
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7].map(d => (
              <button key={d} type="button" onClick={() => set('weekdays', form.weekdays.includes(d) ? form.weekdays.filter(x => x !== d) : [...form.weekdays, d].sort())}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${form.weekdays.includes(d) ? 'border-primary bg-primary/10 text-primary' : 'border-border'}`}>
                {weekdayShort(d, locale)}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label className="block text-xs font-semibold text-muted-foreground">{t('gmPrivateStart')}
            <input type="time" className={`${inputCls} mt-1`} value={minuteLabel(form.start_minute).replace('.', ':')}
              onChange={e => { const [h, m] = e.target.value.split(':').map(Number); if (Number.isFinite(h)) set('start_minute', h * 60 + (m || 0)) }} />
          </label>
          <label className="block text-xs font-semibold text-muted-foreground">{t('gcDuration')}
            <NumericInput type="number" min={15} max={300} className={`${inputCls} mt-1`} value={form.duration_minutes} onChange={e => set('duration_minutes', Number(e.target.value))} />
          </label>
          <label className="block text-xs font-semibold text-muted-foreground">{t('gcCapacity')}
            <NumericInput type="number" min={1} className={`${inputCls} mt-1`} value={form.capacity} onChange={e => set('capacity', Number(e.target.value))} />
          </label>
        </div>
        <label className="block text-xs font-semibold text-muted-foreground">{t('gmCoach')}
          <select className={`${inputCls} mt-1`} value={form.trainer_id ?? ''} onChange={e => set('trainer_id', e.target.value || null)}>
            <option value="">{t('gmNoCoach')}</option>
            {employees.map(e => <option key={e.id} value={e.id}>{toTitleCase(e.name)}</option>)}
          </select>
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">{t('gcAccess')}
          <select className={`${inputCls} mt-1`} value={form.access_id ?? ''} onChange={e => set('access_id', e.target.value || null)}>
            <option value="">{t('gcAnyAccess')}</option>
            {accesses.map(([id, name]) => <option key={id} value={id}>{toTitleCase(name)}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={e => set('is_active', e.target.checked)} />{t('gcActive')}</label>
        <button type="submit" className={`${primaryBtn} w-full`} disabled={busy || !valid}>{t('actionSave')}</button>
      </Form>
    </Modal>
  )
}

/** Buat sesi dari jadwal mingguan mulai tanggal pilihan. Tanggal lampau =
 *  mencatat kelas yang sudah berjalan. */
function ScheduleDialog({ template, busy, onClose, onSave }: {
  template: GymClassTemplate; busy: boolean; onClose: () => void; onSave: (from: string, weeks: number) => void
}) {
  const today = ymd(new Date())
  const min = ymd(dayFromToday(-CLASS_BACKDATE_DAYS))
  const [from, setFrom] = useState(today)
  const [weeks, setWeeks] = useState(4)
  const valid = !!from && from >= min && weeks >= 1 && weeks <= 12
  return (
    <Modal open onClose={onClose} title={`${t('gcGenerate')} · ${toTitleCase(template.name)}`} size="sm">
      <Form onSubmit={e => { e.preventDefault(); if (valid) onSave(from, weeks) }} className="space-y-3">
        <label className="block text-xs font-semibold text-muted-foreground">{t('gcFromDate')}
          <input type="date" className={`${inputCls} mt-1`} min={min} value={from} onChange={e => setFrom(e.target.value)} />
          <span className="mt-1 block font-normal">{from && from < today ? t('gcFromPastHint') : t('gcFromHint')}</span>
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">{t('gcWeeks')}
          <NumericInput type="number" min={1} max={12} className={`${inputCls} mt-1`} value={weeks} onChange={e => setWeeks(Number(e.target.value))} />
        </label>
        <button type="submit" className={`${primaryBtn} w-full`} disabled={busy || !valid}>{t('gcGenerate')}</button>
      </Form>
    </Modal>
  )
}

/** Hapus sekaligus sesi batal dan sisa sesi dari kelas yang sudah dihapus. */
function CleanupDialog({ found, busy, onClose, onSave }: {
  found: ClassCleanup; busy: boolean; onClose: () => void
  onSave: (pick: { cancelled: boolean; deleted_classes: boolean }) => void
}) {
  const [cancelled, setCancelled] = useState(found.cancelled > 0)
  const [deleted, setDeleted] = useState(found.deleted_classes > 0)
  const n = (cancelled ? found.cancelled : 0) + (deleted ? found.deleted_classes : 0)
  return (
    <Modal open onClose={onClose} title={t('gcCleanupTitle')} size="sm">
      <Form onSubmit={e => { e.preventDefault(); if (n > 0) onSave({ cancelled, deleted_classes: deleted }) }} className="space-y-3">
        <p className="text-sm text-muted-foreground">{t('gcCleanupHint')}</p>
        {found.deleted_classes > 0 && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={deleted} onChange={e => setDeleted(e.target.checked)} />{t('gcCleanupDeleted', { n: found.deleted_classes })}</label>
        )}
        {found.cancelled > 0 && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cancelled} onChange={e => setCancelled(e.target.checked)} />{t('gcCleanupCancelled', { n: found.cancelled })}</label>
        )}
        {deleted && found.bookings > 0 && <p className="text-sm text-red-600">{t('gcCleanupBookings', { n: found.bookings })}</p>}
        <button type="submit" className={`${primaryBtn} w-full`} disabled={busy || n === 0}>{t('gcCleanupAction', { n })}</button>
      </Form>
    </Modal>
  )
}

/** Nama tempat, tautan "Buka di Maps" bila ada link peta. Tebal = lokasi
 *  khusus sesi ini (pindah tempat). */
function LocationCell({ name, url, moved = false }: { name: string | null; url: string | null; moved?: boolean }) {
  if (!name && !url) return <>–</>
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      {name && <span className={moved ? 'font-semibold text-primary' : ''}>{name}</span>}
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
          <ExternalLink className="size-3" />{t('gcOpenMap')}
        </a>
      )}
    </span>
  )
}

/** Ganti lokasi satu sesi: nama tempat dan link petanya. */
function SessionLocationDialog({ session, fallback, busy, onClose, onSave }: {
  session: GymClassSession; fallback: string; busy: boolean; onClose: () => void
  onSave: (name: string | null, url: string | null) => void
}) {
  const [name, setName] = useState(session.session_location ?? '')
  const [url, setUrl] = useState(session.session_location_url ?? '')
  return (
    <Modal open onClose={onClose} title={t('gcSessionLocation')}>
      <Form onSubmit={e => { e.preventDefault(); onSave(name.trim() || null, url.trim() || null) }} className="space-y-3">
        <p className="text-sm text-muted-foreground">{t('gcSessionLocationFollow', { place: fallback })}</p>
        <label className="block text-xs font-semibold text-muted-foreground">{t('gcLocation')}
          <input className={`${inputCls} mt-1`} maxLength={120} value={name} onChange={e => setName(e.target.value)} autoFocus />
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">{t('gcLocationUrl')}
          <input className={`${inputCls} mt-1`} type="url" inputMode="url" placeholder="https://maps.app.goo.gl/…"
            value={url} onChange={e => setUrl(e.target.value)} />
          <span className="mt-1 block font-normal">{t('gcLocationUrlHint')}</span>
        </label>
        <button type="submit" className={`${primaryBtn} w-full`} disabled={busy}>{t('actionSave')}</button>
      </Form>
    </Modal>
  )
}
