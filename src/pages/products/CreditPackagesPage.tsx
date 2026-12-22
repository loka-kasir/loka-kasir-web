import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Trash as Trash2 } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import Form from '@/components/ui/Form'
import NumericInput from '@/components/ui/NumericInput'
import { DataTable } from '@/components/ui/Table'
import { getProducts } from '@/api/products'
import { getCreditPackages, saveCreditPackage, type CreditKind, type CreditPackage } from '@/api/storeSettings'
import { formatCurrency, getErrorMessage, toTitleCase } from '@/lib/utils'
import { t } from '@/lib/i18n'

const inputCls = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'

/** Paket sesi (salon: "5x creambath") atau paket jam (rental: "10 jam PS") —
 *  produk yang memberi saldo sesi/menit ke pelanggan. Sama dengan layar Paket
 *  di aplikasi; saldonya dipakai dari kasir. */
export default function CreditPackagesPage({ kind }: { kind: CreditKind }) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<CreditPackage | 'new' | null>(null)
  const key = ['credit-packages', kind]
  const { data = [], isLoading, isError, refetch } = useQuery({ queryKey: key, queryFn: () => getCreditPackages(kind) })
  const save = useMutation({
    mutationFn: (v: { productId: string; amount: number; targetId: string | null }) => saveCreditPackage(kind, v.productId, v.amount, v.targetId),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: key }); toast.success(t('saved')); setEditing(null) },
    onError: e => toast.error(getErrorMessage(e)),
  })
  const session = kind === 'session'
  const amountLabel = (n: number) => session ? t('cpSessions', { n }) : t('cpMinutes', { n })
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={session ? t('cpSessionTitle') : t('cpTimeTitle')} subtitle={session ? t('cpSessionHint') : t('cpTimeHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <button type="button" onClick={() => setEditing('new')}
          className="ml-auto flex w-fit items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Plus className="size-4" />{t('cpAdd')}</button>
        <DataTable<CreditPackage> framed
          loading={isLoading} error={isError} onRetry={() => void refetch()} data={data} emptyMessage={t('cpEmpty')} onRowClick={setEditing}
          columns={[
            { key: 'name', label: t('cpProduct'), render: r => toTitleCase(r.name) },
            { key: 'price', label: t('gmPrice'), render: r => r.price != null ? formatCurrency(r.price) : '–' },
            { key: 'amount', label: session ? t('cpSessionsCol') : t('cpMinutesCol'), render: r => amountLabel(r.amount) },
            { key: 'target', label: session ? t('cpService') : t('cpUnit'), render: r => toTitleCase(r.target_name) },
            { key: 'del', label: '', render: r => (
              <button type="button" aria-label={t('actionDelete')} className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                onClick={e => { e.stopPropagation(); save.mutate({ productId: r.product_id, amount: 0, targetId: null }) }}><Trash2 className="size-4" /></button>
            ) },
          ]}
        />
      </div>
      {editing && <PackageDialog kind={kind} pkg={editing === 'new' ? null : editing} busy={save.isPending}
        onClose={() => setEditing(null)} onSave={v => save.mutate(v)} />}
    </div>
  )
}

function PackageDialog({ kind, pkg, busy, onClose, onSave }: {
  kind: CreditKind; pkg: CreditPackage | null; busy: boolean; onClose: () => void
  onSave: (v: { productId: string; amount: number; targetId: string | null }) => void
}) {
  const { data: products = [] } = useQuery({
    queryKey: ['products-all-lite'],
    queryFn: () => getProducts({ limit: 500 }).then(r => r.data.data ?? []),
  })
  const [productId, setProductId] = useState(pkg?.product_id ?? '')
  const [targetId, setTargetId] = useState(pkg?.target_id ?? '')
  const [amount, setAmount] = useState(pkg?.amount ?? (kind === 'session' ? 5 : 60))
  const session = kind === 'session'
  const valid = productId && targetId && productId !== targetId && amount > 0
  return (
    <Modal open onClose={onClose} title={pkg ? toTitleCase(pkg.name) : t('cpAdd')} size="sm">
      <Form onSubmit={e => { e.preventDefault(); if (valid) onSave({ productId, amount, targetId }) }} className="space-y-3">
        <label className="block text-xs font-semibold text-muted-foreground">{t('cpProduct')}
          <select className={`${inputCls} mt-1`} value={productId} disabled={!!pkg} onChange={e => setProductId(e.target.value)}>
            <option value="">–</option>
            {products.map(p => <option key={p.id} value={p.id}>{toTitleCase(p.name)}</option>)}
          </select>
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">{session ? t('cpSessionsCol') : t('cpMinutesCol')}
          <NumericInput type="number" min={1} className={`${inputCls} mt-1`} value={amount} onChange={e => setAmount(Number(e.target.value))} />
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">{session ? t('cpService') : t('cpUnit')}
          <select className={`${inputCls} mt-1`} value={targetId} onChange={e => setTargetId(e.target.value)}>
            <option value="">–</option>
            {products.filter(p => p.id !== productId).map(p => <option key={p.id} value={p.id}>{toTitleCase(p.name)}</option>)}
          </select>
        </label>
        <p className="text-xs text-muted-foreground">{session ? t('cpSessionHelp') : t('cpTimeHelp')}</p>
        <button type="submit" className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={busy || !valid}>{t('actionSave')}</button>
      </Form>
    </Modal>
  )
}
