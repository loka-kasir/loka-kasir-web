import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Trash as Trash2 } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import Form from '@/components/ui/Form'
import NumericInput from '@/components/ui/NumericInput'
import { DataTable } from '@/components/ui/Table'
import { getProducts } from '@/api/products'
import { getSaleUnits, replaceSaleUnits, type SaleUnit } from '@/api/storeSettings'
import { formatCurrency, getErrorMessage, toTitleCase } from '@/lib/utils'
import { t } from '@/lib/i18n'

const inputCls = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'

interface Row { productId: string; productName: string; units: SaleUnit[] }

/** Satuan jual (dus/pak/renteng) per produk — sama dengan layar Satuan Jual
 *  di aplikasi: konversi ke satuan dasar, harga, dan barcode sendiri. */
export default function SaleUnitsPage() {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const units = useQuery({ queryKey: ['sale-units'], queryFn: getSaleUnits })
  const products = useQuery({ queryKey: ['products-all-lite'], queryFn: () => getProducts({ limit: 500 }).then(r => r.data.data ?? []) })
  const rows = useMemo<Row[]>(() => {
    const names = new Map((products.data ?? []).map(p => [p.id, p.name]))
    const by = new Map<string, SaleUnit[]>()
    for (const u of units.data ?? []) by.set(u.product_id!, [...(by.get(u.product_id!) ?? []), u])
    return [...by.entries()].map(([productId, list]) => ({ productId, productName: names.get(productId) ?? '–', units: list }))
  }, [units.data, products.data])
  const save = useMutation({
    mutationFn: (v: { productId: string; units: SaleUnit[] }) => replaceSaleUnits(v.productId, v.units),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['sale-units'] }); toast.success(t('saved')); setEditing(null) },
    onError: e => toast.error(getErrorMessage(e)),
  })
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('suTitle')} subtitle={t('suHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <button type="button" onClick={() => setEditing('new')}
          className="ml-auto flex w-fit items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Plus className="size-4" />{t('suAdd')}</button>
        <DataTable<Row> framed
          loading={units.isLoading} error={units.isError} onRetry={() => void units.refetch()} data={rows} emptyMessage={t('suEmpty')} onRowClick={setEditing}
          columns={[
            { key: 'p', label: t('cpProduct'), render: r => toTitleCase(r.productName) },
            { key: 'u', label: t('suUnits'), render: r => r.units.map(u => `${u.name} (${u.conversion}) · ${formatCurrency(u.sell_price)}`).join(' · ') },
          ]}
        />
      </div>
      {editing && <UnitsDialog row={editing === 'new' ? null : editing} products={(products.data ?? []).map(p => ({ id: p.id, name: p.name }))}
        busy={save.isPending} onClose={() => setEditing(null)} onSave={v => save.mutate(v)} />}
    </div>
  )
}

function UnitsDialog({ row, products, busy, onClose, onSave }: {
  row: Row | null; products: { id: string; name: string }[]; busy: boolean; onClose: () => void
  onSave: (v: { productId: string; units: SaleUnit[] }) => void
}) {
  const [productId, setProductId] = useState(row?.productId ?? '')
  const [units, setUnits] = useState<SaleUnit[]>(row?.units ?? [{ name: 'Dus', conversion: 12, sell_price: 0, barcode: null }])
  const upd = (i: number, patch: Partial<SaleUnit>) => setUnits(us => us.map((u, j) => j === i ? { ...u, ...patch } : u))
  const valid = productId && units.every(u => u.name.trim() && u.conversion > 1 && u.sell_price > 0)
  return (
    <Modal open onClose={onClose} title={row ? toTitleCase(row.productName) : t('suAdd')}>
      <Form onSubmit={e => { e.preventDefault(); if (valid) onSave({ productId, units }) }} className="space-y-3">
        <select className={inputCls} value={productId} disabled={!!row} onChange={e => setProductId(e.target.value)}>
          <option value="">{t('cpProduct')}</option>
          {products.map(p => <option key={p.id} value={p.id}>{toTitleCase(p.name)}</option>)}
        </select>
        {units.map((u, i) => (
          <div key={i} className="grid grid-cols-2 items-end gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_90px_1fr_1fr_auto] sm:border-0 sm:p-0">
            <label className="text-xs font-semibold text-muted-foreground">{t('suName')}<input className={`${inputCls} mt-1`} value={u.name} onChange={e => upd(i, { name: e.target.value })} /></label>
            <label className="text-xs font-semibold text-muted-foreground">{t('suConversion')}<NumericInput type="number" min={2} className={`${inputCls} mt-1`} value={u.conversion} onChange={e => upd(i, { conversion: Number(e.target.value) })} /></label>
            <label className="text-xs font-semibold text-muted-foreground">{t('gmPrice')}<NumericInput type="number" min={0} className={`${inputCls} mt-1`} value={u.sell_price} onChange={e => upd(i, { sell_price: Number(e.target.value) })} /></label>
            <label className="text-xs font-semibold text-muted-foreground">Barcode<input className={`${inputCls} mt-1`} value={u.barcode ?? ''} onChange={e => upd(i, { barcode: e.target.value })} /></label>
            <button type="button" aria-label={t('actionDelete')} className="col-span-2 mb-1 flex items-center justify-center justify-self-end rounded p-1 text-red-600 sm:col-span-1 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={() => setUnits(us => us.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>
          </div>
        ))}
        <button type="button" className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold" onClick={() => setUnits(us => [...us, { name: '', conversion: 2, sell_price: 0, barcode: null }])}>
          <Plus className="mr-1 inline size-3.5" />{t('suAddUnit')}
        </button>
        <p className="text-xs text-muted-foreground">{t('suHelp')}</p>
        <button type="submit" className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={busy || !valid}>{t('actionSave')}</button>
      </Form>
    </Modal>
  )
}
