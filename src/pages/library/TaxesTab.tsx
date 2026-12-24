import NumericInput from '@/components/ui/NumericInput'
import Form from '@/components/ui/Form'
import { useState, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus } from '@/components/icons/loka'
import { EditButton, DeleteButton } from '@/components/ui/RowActions'
import toast from 'react-hot-toast'
import { DataTable } from '@/components/ui/Table'
import Pagination from '@/components/ui/Pagination'
import Modal from '@/components/ui/Modal'
import Badge from '@/components/ui/Badge'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { getTaxes, createTax, updateTax, deleteTax } from '@/api/library'
import type { Tax } from '@/types'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { activeMoney } from '@/lib/money'

const emptyForm = {
  name: '',
  amount: 0,
  is_percentage: true,
  is_global: false,
  is_active: true,
}

type TaxForm = typeof emptyForm

export default function TaxesTab() {
  const fieldId = useId()
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [modal, setModal] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Tax | null>(null)
  const [form, setForm] = useState<TaxForm>(emptyForm)

  const set = (key: keyof TaxForm, value: unknown) => setForm((f) => ({ ...f, [key]: value }))

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['taxes', { page, limit: 10 }],
    queryFn: () => getTaxes({ page, limit: 10 }),
  })

  const items = data?.data?.data ?? []
  const pagination = data?.data?.pagination

  const toPayload = (f: TaxForm) => ({
    name: f.name.trim(),
    amount: Number(f.amount),
    is_percentage: f.is_percentage,
    is_global: f.is_global,
    is_active: f.is_active,
  })

  const createMut = useMutation({
    mutationFn: () => createTax(toPayload(form)),
    onSuccess: () => { toast.success(t('taxCreated')); qc.invalidateQueries({ queryKey: ['taxes'] }); qc.invalidateQueries({ queryKey: ['taxes-selector'] }); setModal(false) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const updateMut = useMutation({
    mutationFn: () => updateTax(editing!.id, toPayload(form)),
    onSuccess: () => { toast.success(t('taxUpdated')); qc.invalidateQueries({ queryKey: ['taxes'] }); qc.invalidateQueries({ queryKey: ['taxes-selector'] }); setModal(false) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteTax(id),
    onSuccess: () => { toast.success(t('taxDeleted')); qc.invalidateQueries({ queryKey: ['taxes'] }); qc.invalidateQueries({ queryKey: ['taxes-selector'] }); setDeleteId(null) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const openCreate = () => { setEditing(null); setForm(emptyForm); setModal(true) }
  const openEdit = (row: Tax) => {
    setEditing(row)
    setForm({ name: row.name, amount: row.amount, is_percentage: row.is_percentage, is_global: row.is_global, is_active: row.is_active })
    setModal(true)
  }

  const columns = [
    { key: 'name', label: t('taxName'), render: (row: Tax) => <span className="font-medium text-foreground">{row.name}</span> },
    {
      key: 'amount', label: t('labelValue'),
      render: (row: Tax) => (
        <span className="font-semibold text-foreground">{row.amount}{row.is_percentage ? '%' : ' Rp'}</span>
      ),
    },
    {
      key: 'is_global', label: t('labelScope'),
      render: (row: Tax) => row.is_global
        ? <Badge variant="blue">{t('taxGlobal')}</Badge>
        : <Badge variant="yellow">{t('taxPerProduct')}</Badge>,
    },
    {
      key: 'is_active', label: t('labelStatus'),
      render: (row: Tax) => row.is_active
        ? <Badge variant="green">{t('statusActive')}</Badge>
        : <Badge variant="red">{t('statusInactiveShort')}</Badge>,
    },
    {
      key: 'actions', label: '',
      render: (row: Tax) => (
        <div className="flex gap-1 justify-end">
          <EditButton onClick={() => openEdit(row)} />
          <DeleteButton onClick={() => setDeleteId(row.id)} />
        </div>
      ),
    },
  ]

  return (
    <>
      <div className="bg-card rounded-2xl border border-border">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{t('taxCountLabel', { count: pagination?.total ?? 0 })}</span>
          <button onClick={openCreate} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition">
            <Plus size={15} /> {t('actionAdd')}
          </button>
        </div>
        <DataTable serverPaginated columns={columns as never[]} data={items as never[]} loading={isLoading} error={error} onRetry={refetch} />
        <Pagination page={page} total={pagination?.total ?? 0} limit={10} onChange={setPage} />
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? t('taxEdit') : t('taxAdd')} size="sm">
        <Form onSubmit={(e) => { e.preventDefault(); if (editing) updateMut.mutate(); else createMut.mutate() }} className="space-y-4">
          <div>
            <label htmlFor={`${fieldId}-1`} className="block text-sm font-medium text-foreground mb-1">{t('taxName')}</label>
            <input id={`${fieldId}-1`} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder={t('taxExample')} required className="w-full px-3 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${fieldId}-2`} className="block text-sm font-medium text-foreground mb-1">{t('labelTypeShort')}</label>
              <SearchableSelect id={`${fieldId}-2`} value={form.is_percentage ? 'pct' : 'fix'} onChange={(v) => set('is_percentage', v === 'pct')} className="w-full" clearable={false} label={t('labelTypeShort')}
                options={[{ value: 'pct', label: t('amountPercent') }, { value: 'fix', label: t('amountFixed') }]} />
            </div>
            <div>
              <label htmlFor={`${fieldId}-3`} className="block text-sm font-medium text-foreground mb-1">
                {t('valueWithUnit', { unit: form.is_percentage ? '%' : activeMoney().currency })}
              </label>
              <NumericInput id={`${fieldId}-3`} type="number" min={0} max={form.is_percentage ? 100 : undefined} step="any" value={form.amount} onChange={(e) => set('amount', e.target.value)} required className="w-full px-3 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
          <div className="flex flex-wrap gap-4">
            {([
              { key: 'is_global', label: t('taxGlobalAll') },
              { key: 'is_active', label: t('statusActive') },
            ] as const).map((f) => (
              <label key={f.key} className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={form[f.key]} onChange={(e) => set(f.key, e.target.checked)} className="w-4 h-4 rounded accent-blue-600" />
                <span className="text-sm text-foreground">{f.label}</span>
              </label>
            ))}
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={() => setModal(false)} className="flex-1 py-2.5 border border-border text-muted-foreground text-sm rounded-xl hover:bg-muted">{t('actionCancel')}</button>
            <button type="submit" disabled={createMut.isPending || updateMut.isPending} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl disabled:opacity-60">
              {createMut.isPending || updateMut.isPending ? t('saving') : t('actionSave')}
            </button>
          </div>
        </Form>
      </Modal>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title={t('taxDelete')} size="sm">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{t('taxDeleteConfirm')}</p>
          <div className="flex gap-3">
            <button onClick={() => setDeleteId(null)} className="flex-1 py-2.5 border border-border text-muted-foreground text-sm rounded-xl hover:bg-muted">{t('actionCancel')}</button>
            <button onClick={() => deleteMut.mutate(deleteId!)} disabled={deleteMut.isPending} className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold rounded-xl disabled:opacity-60">
              {deleteMut.isPending ? 'Menghapus...' : t('actionDelete')}
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
