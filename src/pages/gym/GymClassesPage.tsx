import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Trash2 } from 'lucide-react'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import Form from '@/components/ui/Form'
import NumericInput from '@/components/ui/NumericInput'
import { DataTable } from '@/components/ui/Table'
import { getEmployees } from '@/api/employees'
import {
  cancelClassSession, deleteClassTemplate, generateClassSessions, getClassSessions, getClassTemplates, getGymPlans,
  minuteLabel, saveClassTemplate, weekdayShort, type GymClassSession, type GymClassTemplate, type GymClassTemplateInput,
} from '@/api/gym'
import { usePermissions, PERMS } from '@/hooks/usePermissions'
import { activeLocale, t } from '@/lib/i18n'
import { getErrorMessage, toTitleCase } from '@/lib/utils'
import { inputCls, outlineBtn, primaryBtn, ymd, ymdLabel } from './gymShared'

/** Kelas grup (kelas klub): templat mingguan dan sesi 14 hari ke depan —
 *  padanan layar Kelas & Jadwal di aplikasi kasir. */
export default function GymClassesPage() {
  const qc = useQueryClient()
  const locale = activeLocale()
  const { can } = usePermissions()
  const canManage = can(PERMS.MEMBER_MANAGE)
  const [editing, setEditing] = useState<GymClassTemplate | 'new' | null>(null)
  const range = useMemo(() => {
    const from = new Date(); const to = new Date(); to.setDate(to.getDate() + 14)
    return { from: ymd(from), to: ymd(to) }
  }, [])
  const templates = useQuery({ queryKey: ['gym-classes'], queryFn: getClassTemplates })
  const sessions = useQuery({ queryKey: ['gym-class-sessions', range.from], queryFn: () => getClassSessions(range.from, range.to) })
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['gym-classes'] })
    void qc.invalidateQueries({ queryKey: ['gym-class-sessions'] })
  }
  const run = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => { refresh(); toast.success(t('saved')) },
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
          <DataTable<GymClassTemplate>
            loading={templates.isLoading} error={templates.isError} onRetry={() => void templates.refetch()}
            data={templates.data ?? []} emptyMessage={t('gcNoTemplates')}
            onRowClick={canManage ? row => setEditing(row) : undefined}
            columns={[
              { key: 'name', label: t('gcName'), render: r => <span className={r.is_active ? '' : 'opacity-50'}>{toTitleCase(r.name)}</span> },
              { key: 'days', label: t('gcDays'), render: r => r.weekdays.map(d => weekdayShort(d, locale)).join(', ') },
              { key: 'time', label: t('gcTime'), render: r => `${minuteLabel(r.start_minute)}–${minuteLabel(r.start_minute + r.duration_minutes)}` },
              { key: 'coach', label: t('gmCoach'), render: r => r.trainer_name ? toTitleCase(r.trainer_name) : '–' },
              { key: 'cap', label: t('gcCapacity'), render: r => r.capacity },
              { key: 'actions', label: '', render: r => canManage ? (
                <div className="flex gap-1">
                  <button type="button" className={outlineBtn} onClick={e => { e.stopPropagation(); run.mutate(() => generateClassSessions(r.id, range.from, 4)) }}>{t('gcGenerate')}</button>
                  <button type="button" aria-label={t('actionDelete')} className="rounded p-1 text-red-600 hover:bg-red-50"
                    onClick={e => { e.stopPropagation(); if (window.confirm(t('gcDeleteConfirm'))) run.mutate(() => deleteClassTemplate(r.id)) }}><Trash2 className="size-4" /></button>
                </div>
              ) : null },
            ]}
          />
        </section>
        <section className="space-y-3">
          <p className="font-semibold">{t('gcSessions')}</p>
          <DataTable<GymClassSession>
            loading={sessions.isLoading} error={sessions.isError} onRetry={() => void sessions.refetch()}
            data={sessions.data ?? []} emptyMessage={t('gcNoSessions')}
            columns={[
              { key: 'date', label: t('gcDate'), render: r => ymdLabel(r.date, locale) },
              { key: 'time', label: t('gcTime'), render: r => `${r.start_time}–${r.end_time}` },
              { key: 'name', label: t('gcName'), render: r => <span className={r.status === 'CANCELLED' ? 'line-through opacity-60' : ''}>{toTitleCase(r.name)}</span> },
              { key: 'coach', label: t('gmCoach'), render: r => r.trainer_name ? toTitleCase(r.trainer_name) : '–' },
              { key: 'booked', label: t('gcBooked'), render: r => `${r.booked}/${r.capacity}` },
              { key: 'actions', label: '', render: r => canManage && r.status !== 'CANCELLED' ? (
                <button type="button" className={`${outlineBtn} text-red-600`} onClick={() => {
                  const reason = window.prompt(t('gcCancelReason'))
                  if (reason?.trim()) run.mutate(() => cancelClassSession(r.id, reason.trim()))
                }}>{t('gcCancel')}</button>
              ) : r.status === 'CANCELLED' ? t('gcCancelled') : null },
            ]}
          />
        </section>
      </div>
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
    trainer_id: template?.trainer_id ?? null, access_id: template?.access_id ?? null, capacity: template?.capacity ?? 10,
    duration_minutes: template?.duration_minutes ?? 60, weekdays: template?.weekdays ?? [], start_minute: template?.start_minute ?? 16 * 60,
    cancel_cutoff_hours: template?.cancel_cutoff_hours ?? 2, is_active: template?.is_active ?? true,
  }))
  const set = <K extends keyof GymClassTemplateInput>(k: K, v: GymClassTemplateInput[K]) => setForm(f => ({ ...f, [k]: v }))
  const valid = form.name.trim() && form.weekdays.length > 0 && form.capacity > 0 && form.duration_minutes > 0
  return (
    <Modal open onClose={onClose} title={template ? toTitleCase(template.name) : t('gcAdd')}>
      <Form onSubmit={e => { e.preventDefault(); if (valid) onSave({ ...form, name: form.name.trim() }, template?.id) }} className="space-y-3">
        <label className="block text-xs font-semibold text-muted-foreground">{t('gcName')}
          <input className={`${inputCls} mt-1`} value={form.name} onChange={e => set('name', e.target.value)} />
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
        <div className="grid grid-cols-3 gap-3">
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
