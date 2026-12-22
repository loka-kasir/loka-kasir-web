import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import Form from '@/components/ui/Form'
import NumericInput from '@/components/ui/NumericInput'
import { DataTable } from '@/components/ui/Table'
import { getGymPlans, saveGymPlan, type MemberPlan } from '@/api/gym'
import { t } from '@/lib/i18n'
import { formatCurrency, getErrorMessage, toTitleCase } from '@/lib/utils'
import { inputCls, primaryBtn } from './gymShared'

/** Paket member/kursus: masa aktif (hari) dan kuota pertemuan per produk —
 *  sama dengan layar Paket di aplikasi. Harga & gambar tetap di Produk. */
export default function GymPlansPage() {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<MemberPlan | null>(null)
  const { data = [], isLoading, isError, refetch } = useQuery({ queryKey: ['gym-plans'], queryFn: getGymPlans })
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('gmPlans')} subtitle={t('gmPlansHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        <DataTable<MemberPlan> framed
          loading={isLoading} error={isError} onRetry={() => void refetch()}
          data={data} emptyMessage={t('gmNoPlans')} onRowClick={setEditing}
          columns={[
            { key: 'name', label: t('gmPackage'), render: r => toTitleCase(r.name) },
            { key: 'price', label: t('gmPrice'), render: r => r.price != null ? formatCurrency(r.price) : '–' },
            { key: 'days', label: t('gmDaysLabel'), render: r => t('gmDays', { n: r.days }) },
            { key: 'visits', label: t('gmVisitsLabel'), render: r => r.visits > 0 ? t('gmVisits', { n: r.visits }) : t('gmUnlimited') },
            { key: 'active', label: t('gmSold'), render: r => r.is_active ? '✓' : '–' },
          ]}
        />
      </div>
      {editing && <PlanDialog plan={editing} onClose={() => setEditing(null)} onSaved={() => void qc.invalidateQueries({ queryKey: ['gym-plans'] })} />}
    </div>
  )
}

function PlanDialog({ plan, onClose, onSaved }: { plan: MemberPlan; onClose: () => void; onSaved: () => void }) {
  const [days, setDays] = useState(plan.days)
  const [visits, setVisits] = useState(plan.visits)
  const save = useMutation({
    mutationFn: () => saveGymPlan(plan.product_id, { days, visits, access_id: plan.access_id }),
    onSuccess: () => { onSaved(); toast.success(t('saved')); onClose() },
    onError: e => toast.error(getErrorMessage(e)),
  })
  return (
    <Modal open onClose={onClose} title={toTitleCase(plan.name)} size="sm">
      <Form onSubmit={e => { e.preventDefault(); save.mutate() }} className="space-y-3">
        <label className="block text-xs font-semibold text-muted-foreground">{t('gmDaysLabel')}
          <NumericInput type="number" min={1} max={3660} className={`${inputCls} mt-1`} value={days} onChange={e => setDays(Number(e.target.value))} />
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">{t('gmVisitsLabel')}
          <NumericInput type="number" min={0} className={`${inputCls} mt-1`} value={visits} onChange={e => setVisits(Number(e.target.value))} />
        </label>
        <p className="text-xs text-muted-foreground">{t('gmVisitsZeroHint')}</p>
        <button type="submit" className={`${primaryBtn} w-full`} disabled={save.isPending || !(days >= 1)}>{t('actionSave')}</button>
      </Form>
    </Modal>
  )
}
