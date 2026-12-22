import Form from '@/components/ui/Form'
import NumericInput from '@/components/ui/NumericInput'
import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash as Trash2 } from '@/components/icons/loka'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import { DataTable } from '@/components/ui/Table'
import OutletRequiredState from '@/components/ui/OutletRequiredState'
import { getCourts, saveCourt, deleteCourt, isDailyUnit, type Court } from '@/api/booking'
import { useOutletStore } from '@/store/outletStore'
import { getErrorMessage, formatCurrency } from '@/lib/utils'
import { t } from '@/lib/i18n'

/** Unit mobil rental: unit harian (billing_unit DAY) — tarif per 24 jam,
 *  denda telat per jam, dan jaminan bawaan. Sewa, serah terima, dan
 *  pengembalian dijalankan dari aplikasi kasir (papan Rental Mobil). */
const EMPTY: Omit<Court, 'id'> = {
  name: '',
  sport: 'LAINNYA',
  hourly_rate: 0,
  open_minute: 0,
  close_minute: 24 * 60,
  slot_minutes: 60,
  is_active: true,
  sort_order: 0,
  billing_unit: 'DAY',
  daily_rate: 0,
  late_fee_per_hour: 0,
  late_grace_minutes: 60,
  security_deposit: 0,
  half_day_rate: 0,
  driver_daily_rate: 0,
}

const inputCls = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'

function UnitModal({ onClose, outletId, editing }: {
  onClose: () => void
  outletId: string
  editing: Court | null
}) {
  const qc = useQueryClient()
  const [form, setForm] = useState<Omit<Court, 'id'>>({ ...EMPTY, ...(editing ?? {}), billing_unit: 'DAY' })
  const num = (key: keyof Court) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [key]: Number(e.target.value) }))

  const halfDayTooHigh = (form.half_day_rate ?? 0) > (form.daily_rate ?? 0)

  const save = useMutation({
    mutationFn: () => saveCourt(outletId, { ...form, name: form.name.trim() }, editing?.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['car-units'] })
      toast.success(t('saved'))
      onClose()
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  return (
    <Modal open onClose={onClose} title={editing ? t('crEditUnit') : t('crAddUnit')}>
      <Form onSubmit={event => { event.preventDefault(); save.mutate() }} className="space-y-4">
        <div>
          <p className="text-sm font-medium mb-1">{t('crUnitName')}</p>
          <input className={inputCls} placeholder={t('crUnitNameHint')}
            value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
        </div>
        <div>
          <p className="text-sm font-medium mb-1">{t('crDailyRate')}</p>
          <NumericInput type="number" min={0} step="any" className={inputCls}
            value={form.daily_rate ?? 0} onChange={num('daily_rate')} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-sm font-medium mb-1">{t('crHalfDayRate')}</p>
            <NumericInput type="number" min={0} step="any" className={inputCls}
              value={form.half_day_rate ?? 0} onChange={num('half_day_rate')} />
          </div>
          <div>
            <p className="text-sm font-medium mb-1">{t('crDriverDailyRate')}</p>
            <NumericInput type="number" min={0} step="any" className={inputCls}
              value={form.driver_daily_rate ?? 0} onChange={num('driver_daily_rate')} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{t('crHalfDayDriverHint')}</p>
        {halfDayTooHigh && <p className="text-xs text-destructive">{t('crHalfDayRateTooHigh')}</p>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-sm font-medium mb-1">{t('crLateFeePerHour')}</p>
            <NumericInput type="number" min={0} step="any" className={inputCls}
              value={form.late_fee_per_hour ?? 0} onChange={num('late_fee_per_hour')} />
          </div>
          <div>
            <p className="text-sm font-medium mb-1">{t('crGraceMinutes')}</p>
            <NumericInput type="number" min={0} max={1440} step={15} className={inputCls}
              value={form.late_grace_minutes ?? 60} onChange={num('late_grace_minutes')} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{t('crLateFeeHint')}</p>
        <div>
          <p className="text-sm font-medium mb-1">{t('crDefaultDeposit')}</p>
          <NumericInput type="number" min={0} step="any" className={inputCls}
            value={form.security_deposit ?? 0} onChange={num('security_deposit')} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.is_active}
            onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} />
          {t('crUnitActive')}
        </label>
        <button type="submit" disabled={save.isPending || !form.name.trim() || !(form.daily_rate! > 0) || halfDayTooHigh}
          className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {t('actionSave')}
        </button>
      </Form>
    </Modal>
  )
}

export default function CarUnitsPage() {
  const outletId = useOutletStore(s => s.selected?.id) ?? ''
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Court | null>(null)
  const [creating, setCreating] = useState(false)

  const { data: units = [], isLoading } = useQuery({
    queryKey: ['car-units', outletId],
    queryFn: () => getCourts(outletId, true).then(r => (r.data.data ?? []).filter(isDailyUnit)),
    enabled: !!outletId,
  })

  const remove = useMutation({
    mutationFn: (id: string) => deleteCourt(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['car-units'] })
      toast.success(t('saved'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('crUnits')} subtitle={t('crUnitsHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-5">
        {!outletId ? <OutletRequiredState /> : (
          <>
            <button type="button" onClick={() => setCreating(true)}
              className="ml-auto flex w-fit items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
              <Plus className="size-4" />{t('crAddUnit')}
            </button>
            <DataTable<Court> framed
              loading={isLoading}
              data={units}
              emptyMessage={t('crNoUnits')}
              onRowClick={row => setEditing(row)}
              columns={[
                { key: 'name', label: t('crUnitName'), render: r => r.name },
                { key: 'rate', label: t('crDailyRate'), render: r => formatCurrency(r.daily_rate ?? 0) },
                { key: 'late', label: t('crLateFeePerHour'), render: r => (r.late_fee_per_hour ?? 0) > 0 ? formatCurrency(r.late_fee_per_hour ?? 0) : '–' },
                { key: 'deposit', label: t('crDefaultDeposit'), render: r => (r.security_deposit ?? 0) > 0 ? formatCurrency(r.security_deposit ?? 0) : '–' },
                { key: 'active', label: t('crUnitActive'), render: r => r.is_active ? '✓' : '–' },
                {
                  key: 'actions',
                  label: '',
                  render: r => (
                    <button type="button"
                      onClick={e => { e.stopPropagation(); remove.mutate(r.id) }}
                      aria-label={t('actionDelete')}
                      className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10">
                      <Trash2 className="size-4" />
                    </button>
                  ),
                },
              ]}
            />
          </>
        )}
        {(creating || editing) && (
          <UnitModal outletId={outletId} editing={editing}
            onClose={() => { setCreating(false); setEditing(null) }} />
        )}
      </div>
    </div>
  )
}
