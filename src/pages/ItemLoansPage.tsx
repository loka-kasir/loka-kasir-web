import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Minus, Box as Package, Plus, Trash as Trash2, Undo as Undo2 } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import Pagination from '@/components/ui/Pagination'
import Badge from '@/components/ui/Badge'
import Modal from '@/components/ui/Modal'
import EmptyState from '@/components/ui/EmptyState'
import ExportMenu from '@/components/ui/ExportMenu'
import { TableSearchInput } from '@/components/ui/TableTools'
import { Button } from '@/components/ui/button'
import {
  createItemLoan, getItemLoan, getItemLoans, returnItemLoan,
  type ItemLoan, type ItemLoanStatus,
} from '@/api/itemLoans'
import { getProducts } from '@/api/products'
import { useOutletStore } from '@/store/outletStore'
import { PERMS, usePermissions } from '@/hooks/usePermissions'
import { formatDate, formatDateTime, getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import type { Product } from '@/types'

const LIMIT = 20
const inputCls = 'w-full rounded-xl border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'

const statusBadge = (s: ItemLoanStatus) =>
  s === 'OPEN' ? <Badge variant="yellow">{t('loanStatusOpen')}</Badge> : <Badge variant="green">{t('loanStatusReturned')}</Badge>

const lineName = (l: { name: string; variant_name?: string }) => (l.variant_name ? `${l.name} — ${l.variant_name}` : l.name)

/**
 * Peminjaman Barang — padanan layar di aplikasi kasir (Riwayat › Alat).
 *
 * Bawaannya barang yang MASIH dipinjam, karena itu pertanyaan pemilik: "siapa
 * yang masih bawa tenda kita?". Peminjaman gratis: tidak tercatat sebagai
 * penjualan; stok berkurang selama dipinjam dan kembali saat dikembalikan.
 */
export default function ItemLoansPage() {
  const outletId = useOutletStore(s => s.selected?.id)
  const { can } = usePermissions()
  const canCreate = can(PERMS.POS_CREATE_ORDER)
  const [status, setStatus] = useState<ItemLoanStatus | ''>('OPEN')
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    const id = setTimeout(() => { setDebounced(search.trim()); setPage(1) }, 350)
    return () => clearTimeout(id)
  }, [search])

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['item-loans', { status, search: debounced, outletId, page }],
    queryFn: () => getItemLoans({ status, search: debounced || undefined, outlet_id: outletId, page, limit: LIMIT }),
    select: res => res.data.data,
  })
  const loans = data?.items ?? []
  const total = data?.total ?? 0

  const exportRows = async () => {
    // Ekspor seluruh hasil saringan, bukan hanya halaman yang tampil.
    const res = await getItemLoans({ status, search: debounced || undefined, outlet_id: outletId, page: 1, limit: 1000 })
    return res.data.data.items.flatMap(l => l.lines.map(line => ({
      [t('loanTitle')]: l.number,
      [t('labelTime')]: formatDateTime(l.created_at),
      [t('loanBorrower')]: l.customer_name,
      [t('loanBorrowerPhone')]: l.customer_phone,
      [t('loanItems')]: lineName(line),
      [t('labelQuantity')]: line.quantity,
      [t('loanStatusReturned')]: line.returned_quantity,
      [t('labelStatus')]: l.status === 'OPEN' ? t('loanStatusOpen') : t('loanStatusReturned'),
      [t('labelOutlet')]: l.outlet_name,
      [t('loanNotes')]: l.notes,
    })))
  }

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('loanTitle')} subtitle={t('loanHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        <div className="bg-card rounded-2xl border border-border">
          <div className="p-4 border-b border-border flex flex-wrap items-center gap-2">
            {(['OPEN', 'RETURNED', ''] as const).map(s => (
              <button key={s || 'all'} type="button" onClick={() => { setStatus(s); setPage(1) }} data-loan-status={s || 'all'}
                className={`px-3 py-1.5 text-sm rounded-full border ${status === s ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
                {s === 'OPEN' ? t('loanStatusOpen') : s === 'RETURNED' ? t('loanStatusReturned') : t('loanFilterAll')}
              </button>
            ))}
            <TableSearchInput value={search} onChange={setSearch} />
            <div className="ml-auto flex items-center gap-2">
              <ExportMenu rows={exportRows} filename="peminjaman-barang" title={t('loanTitle')} disabled={!total} />
              {canCreate && <Button size="sm" onClick={() => setCreating(true)}><Plus size={14} /> {t('loanNew')}</Button>}
            </div>
          </div>
          <DataTable<ItemLoan> serverPaginated
            data={loans} loading={isLoading} error={error} onRetry={() => void refetch()}
            onRowClick={row => setOpenId(row.id)}
            emptySlot={<EmptyState title={t('loanEmpty')} description={canCreate ? t('loanEmptyHint') : undefined} />}
            columns={[
              { key: 'number', label: t('loanTitle'), render: r => (
                <div><p className="font-mono text-sm font-semibold">{r.number}</p><p className="text-xs text-muted-foreground">{formatDateTime(r.created_at)}</p></div>
              ) },
              { key: 'customer_name', label: t('loanBorrower'), render: r => (
                <div><p className="font-medium">{r.customer_name || '—'}</p>{r.customer_phone && <p className="text-xs text-muted-foreground">{r.customer_phone}</p>}</div>
              ) },
              { key: 'items', label: t('loanItems'), render: r => (
                <div className="text-sm">
                  <p className="line-clamp-2">{r.lines.map(l => `${lineName(l)} ×${l.quantity}`).join(', ')}</p>
                  {r.status === 'OPEN' && r.outstanding_quantity > 0 && <p className="text-xs font-medium text-warning">{t('loanOutstanding', { count: r.outstanding_quantity })}</p>}
                </div>
              ) },
              { key: 'status', label: t('labelStatus'), render: r => (
                <div>{statusBadge(r.status)}{r.returned_at && <p className="mt-1 text-xs text-muted-foreground">{t('loanReturnedOn', { date: formatDate(r.returned_at) })}</p>}</div>
              ) },
              { key: 'outlet_name', label: t('labelOutlet'), render: r => <span className="text-sm text-muted-foreground">{r.outlet_name || '—'}</span> },
            ]}
          />
          <Pagination page={page} total={total} limit={LIMIT} onChange={setPage} />
        </div>
      </div>
      {openId && <LoanDetailModal id={openId} canReturn={canCreate} onClose={() => setOpenId(null)} />}
      {creating && <LoanCreateModal outletId={outletId} onClose={() => setCreating(false)} onCreated={id => { setCreating(false); setOpenId(id) }} />}
    </div>
  )
}

function LoanDetailModal({ id, canReturn, onClose }: { id: string; canReturn: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const { data: loan, isLoading } = useQuery({ queryKey: ['item-loan', id], queryFn: () => getItemLoan(id), select: r => r.data.data })
  const [qty, setQty] = useState<Record<string, number>>({})
  const done = (updated: ItemLoan) => {
    qc.setQueryData(['item-loan', id], { data: { data: updated } })
    void qc.invalidateQueries({ queryKey: ['item-loans'] })
    setQty({})
    toast.success(t('loanReturnDone'))
  }
  const ret = useMutation({
    mutationFn: (input: Parameters<typeof returnItemLoan>[1]) => returnItemLoan(id, input),
    onSuccess: res => done(res.data.data),
    onError: e => toast.error(getErrorMessage(e) || t('loanReturnFailed')),
  })
  const partialLines = Object.entries(qty).filter(([, q]) => q > 0).map(([line_id, quantity]) => ({ line_id, quantity }))

  return (
    <Modal open onClose={onClose} title={loan?.number ?? t('loanTitle')} size="lg">
      {isLoading || !loan ? <div className="h-32 animate-pulse rounded-xl bg-muted" /> : (
        <div className="space-y-4">
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <p><span className="text-muted-foreground">{t('loanBorrower')}: </span><span className="font-medium">{loan.customer_name || '—'}</span>{loan.customer_phone && ` · ${loan.customer_phone}`}</p>
            <p><span className="text-muted-foreground">{t('labelStatus')}: </span>{statusBadge(loan.status)}</p>
            <p><span className="text-muted-foreground">{t('labelTime')}: </span>{formatDateTime(loan.created_at)}</p>
            <p><span className="text-muted-foreground">{t('loanOutlet')}: </span>{loan.outlet_name || '—'}</p>
            {loan.created_by_name && <p className="text-muted-foreground">{t('loanCreatedBy', { name: loan.created_by_name })}</p>}
            {loan.notes && <p className="sm:col-span-2"><span className="text-muted-foreground">{t('loanNotes')}: </span>{loan.notes}</p>}
          </div>
          <div className="rounded-xl border border-border divide-y divide-border">
            {loan.lines.map(l => {
              const left = l.quantity - l.returned_quantity
              const v = qty[l.id] ?? 0
              return (
                <div key={l.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{lineName(l)}</p>
                    <p className="text-xs text-muted-foreground">
                      {t('loanLineReturned', { returned: l.returned_quantity, total: l.quantity })}
                      {left > 0 && ` · ${t('loanLineOut', { count: left })}`}
                    </p>
                  </div>
                  {canReturn && left > 0 && (
                    <div className="flex items-center gap-1" aria-label={t('loanReturnTitle')}>
                      <button type="button" className="rounded-lg border border-border p-1.5 disabled:opacity-40" disabled={v <= 0}
                        onClick={() => setQty(q => ({ ...q, [l.id]: Math.max(0, v - 1) }))}><Minus size={14} /></button>
                      <span className="w-8 text-center text-sm tabular-nums">{v}</span>
                      <button type="button" className="rounded-lg border border-border p-1.5 disabled:opacity-40" disabled={v >= left}
                        onClick={() => setQty(q => ({ ...q, [l.id]: Math.min(left, v + 1) }))}><Plus size={14} /></button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          {canReturn && loan.status === 'OPEN' && (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" disabled={ret.isPending || !partialLines.length}
                onClick={() => ret.mutate({ lines: partialLines })}>{t('loanReturnSave')}</Button>
              <Button disabled={ret.isPending} onClick={() => ret.mutate({ all: true })}><Undo2 size={14} /> {t('loanReturnAll')}</Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

interface DraftLine { key: string; product: Product; variantId: string | null; quantity: number }

function LoanCreateModal({ outletId, onClose, onCreated }: { outletId?: string; onClose: () => void; onCreated: (id: string) => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([])
  const [term, setTerm] = useState('')
  const [debounced, setDebounced] = useState('')
  useEffect(() => {
    const id = setTimeout(() => setDebounced(term.trim()), 300)
    return () => clearTimeout(id)
  }, [term])

  const products = useQuery({
    queryKey: ['loan-product-search', debounced, outletId],
    queryFn: () => getProducts({ search: debounced || undefined, limit: 20, page: 1, outlet_id: outletId }),
    select: r => r.data.data ?? [],
  })

  const add = (p: Product) => {
    const variantId = p.has_variant && p.variants?.length ? p.variants[0].id : null
    setLines(ls => {
      const hit = ls.find(l => l.product.id === p.id && l.variantId === variantId)
      if (hit) return ls.map(l => l === hit ? { ...l, quantity: l.quantity + 1 } : l)
      return [...ls, { key: `${p.id}-${variantId ?? ''}-${Date.now()}`, product: p, variantId, quantity: 1 }]
    })
  }
  const canSave = lines.length > 0 && name.trim() !== ''
  const save = useMutation({
    mutationFn: () => createItemLoan({
      outlet_id: outletId,
      customer_name: name.trim(),
      customer_phone: phone.trim() || undefined,
      notes: notes.trim() || undefined,
      items: lines.map(l => ({ product_id: l.product.id, variant_id: l.variantId, quantity: l.quantity })),
    }),
    onSuccess: res => {
      void qc.invalidateQueries({ queryKey: ['item-loans'] })
      toast.success(t('loanCreated', { number: res.data.data.number }))
      onCreated(res.data.data.id)
    },
    onError: e => toast.error(getErrorMessage(e) || t('loanFailed')),
  })
  const results = useMemo(() => products.data ?? [], [products.data])

  return (
    <Modal open onClose={onClose} title={t('loanNew')} size="lg">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-muted-foreground">{t('loanBorrowerName')}
            <input className={`${inputCls} mt-1`} value={name} onChange={e => setName(e.target.value)} maxLength={120} />
          </label>
          <label className="text-xs font-semibold text-muted-foreground">{t('loanBorrowerPhone')}
            <input className={`${inputCls} mt-1`} value={phone} onChange={e => setPhone(e.target.value)} inputMode="tel" maxLength={30} />
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">{t('loanItems')}</p>
          <input className={inputCls} value={term} onChange={e => setTerm(e.target.value)} placeholder={t('loanSearchItem')} />
          <div className="max-h-44 overflow-y-auto rounded-xl border border-border divide-y divide-border">
            {products.isLoading ? <div className="h-16 animate-pulse bg-muted" />
              : results.length === 0 ? <p className="py-5 text-center text-sm text-muted-foreground">{t('stockNoProductFound')}</p>
              : results.map(p => (
                <button key={p.id} type="button" onClick={() => add(p)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted">
                  {p.image ? <img src={p.image} alt="" className="size-7 rounded-lg object-cover" /> : <div className="flex size-7 items-center justify-center rounded-lg bg-muted"><Package size={12} /></div>}
                  <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
                  <Plus size={14} className="text-primary" />
                </button>
              ))}
          </div>
          {lines.length === 0 ? <p className="text-xs text-muted-foreground">{t('loanNeedItem')}</p> : (
            <div className="rounded-xl border border-border divide-y divide-border">
              {lines.map(l => (
                <div key={l.key} className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{l.product.name}</span>
                  {l.product.has_variant && !!l.product.variants?.length && (
                    <select value={l.variantId ?? ''} className="h-8 rounded-lg border border-border bg-card px-2 text-xs"
                      onChange={e => setLines(ls => ls.map(x => x.key === l.key ? { ...x, variantId: e.target.value } : x))}>
                      {l.product.variants.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                    </select>
                  )}
                  <div className="flex items-center gap-1">
                    <button type="button" className="rounded-lg border border-border p-1" disabled={l.quantity <= 1}
                      onClick={() => setLines(ls => ls.map(x => x.key === l.key ? { ...x, quantity: x.quantity - 1 } : x))}><Minus size={12} /></button>
                    <span className="w-8 text-center text-sm tabular-nums">{l.quantity}</span>
                    <button type="button" className="rounded-lg border border-border p-1"
                      onClick={() => setLines(ls => ls.map(x => x.key === l.key ? { ...x, quantity: x.quantity + 1 } : x))}><Plus size={12} /></button>
                  </div>
                  <button type="button" aria-label={t('actionDelete')} className="rounded p-1 text-destructive hover:bg-destructive/10"
                    onClick={() => setLines(ls => ls.filter(x => x.key !== l.key))}><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        <label className="block text-xs font-semibold text-muted-foreground">{t('loanNotes')}
          <input className={`${inputCls} mt-1`} value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('loanNotesHint')} maxLength={300} />
        </label>
        <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">{t('loanFreeHint')}</p>
        {!name.trim() && lines.length > 0 && <p className="text-xs text-warning">{t('loanNeedBorrower')}</p>}
        <div className="flex justify-end">
          <Button disabled={!canSave || save.isPending} onClick={() => save.mutate()}>{t('loanSave')}</Button>
        </div>
      </div>
    </Modal>
  )
}
