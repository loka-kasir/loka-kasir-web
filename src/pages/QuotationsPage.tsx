import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import Form from '@/components/ui/Form'
import Badge, { type BadgeVariant } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/Table'
import { cancelQuotation, getQuotation, getQuotations, updateQuotation, type Quotation } from '@/api/quotations'
import { formatCurrency, getErrorMessage } from '@/lib/utils'
import { activeLocale, t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'

const inputCls = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'
const STATUS: Record<string, { label: () => string; variant: BadgeVariant }> = {
  OPEN: { label: () => t('qtOpen'), variant: 'blue' },
  CONVERTED: { label: () => t('qtConverted'), variant: 'green' },
  CANCELED: { label: () => t('qtCanceled'), variant: 'gray' },
}

/** Penawaran Harga — padanan daftar Penawaran di aplikasi. Penawaran dibuat
 *  dari keranjang kasir dan dijadikan nota dari kasir (butuh shift); di web
 *  pemilik bisa memantau, mengubah penerima/masa berlaku, dan membatalkan. */
export default function QuotationsPage() {
  const locale = activeLocale()
  const [status, setStatus] = useState('OPEN')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['quotations', status, search],
    queryFn: () => getQuotations({ status: status || undefined, search: search.trim() || undefined, limit: 100 }),
  })
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('qtTitle')} subtitle={t('qtHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {['OPEN', 'CONVERTED', 'CANCELED', ''].map(s => (
            <button key={s || 'all'} type="button" onClick={() => setStatus(s)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${status === s ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
              {s ? STATUS[s].label() : t('qtAll')}
            </button>
          ))}
          <input className={`${inputCls} md:ml-auto md:max-w-xs`} placeholder={t('qtSearch')} value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <DataTable<Quotation> framed searchable={false}
          loading={isLoading} error={isError} onRetry={() => void refetch()} data={data?.items ?? []} emptyMessage={t('qtEmpty')}
          onRowClick={q => setOpenId(q.id)}
          columns={[
            { key: 'no', label: t('qtNumber'), render: q => <span className="font-mono text-xs">{q.number}</span> },
            { key: 'to', label: t('qtRecipient'), render: q => q.recipient_name || q.customer_name || '–' },
            { key: 'total', label: t('qtTotal'), render: q => formatCurrency(q.final_price) },
            { key: 'valid', label: t('qtValidUntil'), render: q => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(q.valid_until)) },
            { key: 'status', label: t('gmStatus'), render: q => <Badge variant={(STATUS[q.status] ?? STATUS.CANCELED).variant}>{(STATUS[q.status] ?? STATUS.CANCELED).label()}</Badge> },
          ]}
        />
      </div>
      {openId && <QuotationDialog id={openId} onClose={() => setOpenId(null)} />}
    </div>
  )
}

function QuotationDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { data } = useQuery({ queryKey: ['quotation', id], queryFn: () => getQuotation(id) })
  return (
    <Modal open onClose={onClose} title={data?.number ?? t('loading')}>
      {data ? <QuotationBody q={data} onClose={onClose} /> : <p className="text-sm text-muted-foreground">{t('loading')}</p>}
    </Modal>
  )
}

function QuotationBody({ q, onClose }: { q: Quotation; onClose: () => void }) {
  const qc = useQueryClient()
  const open = q.status === 'OPEN'
  const [form, setForm] = useState({ recipient_name: q.recipient_name, recipient_address: q.recipient_address, recipient_phone: q.recipient_phone,
    valid_until: q.valid_until.slice(0, 10), notes: q.notes ?? '' })
  const done = () => { void qc.invalidateQueries({ queryKey: ['quotations'] }); void qc.invalidateQueries({ queryKey: ['quotation', q.id] }) }
  const save = useMutation({
    mutationFn: () => updateQuotation(q.id, { ...form, notes: form.notes.trim() || null }),
    onSuccess: () => { done(); toast.success(t('saved')) }, onError: e => toast.error(getErrorMessage(e)),
  })
  const cancel = useMutation({
    mutationFn: () => cancelQuotation(q.id),
    onSuccess: () => { done(); toast.success(t('qtCanceledToast')); onClose() }, onError: e => toast.error(getErrorMessage(e)),
  })
  const field = (k: keyof typeof form, label: string, type = 'text') => (
    <label className="block text-xs font-semibold text-muted-foreground">{label}
      <input type={type} disabled={!open} className={`${inputCls} mt-1`} value={form[k]} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))} />
    </label>
  )
  return (
    <Form onSubmit={e => { e.preventDefault(); save.mutate() }} className="space-y-3">
      <ul className="divide-y divide-border rounded-lg border border-border text-sm">
        {(q.items ?? []).map((it, i) => (
          <li key={i} className="flex justify-between gap-2 px-3 py-2"><span>{it.quantity}× {it.name}</span><span>{formatCurrency(it.sell_price)}</span></li>
        ))}
        <li className="flex justify-between px-3 py-2 font-semibold"><span>{t('qtTotal')}</span><span>{formatCurrency(q.final_price)}</span></li>
      </ul>
      {q.transaction_bill_number && <p className="text-sm">{t('qtBill', { bill: q.transaction_bill_number })}</p>}
      {field('recipient_name', t('qtRecipient'))}
      {field('recipient_phone', t('qtPhone'))}
      {field('recipient_address', t('qtAddress'))}
      {field('valid_until', t('qtValidUntil'), 'date')}
      {field('notes', t('gmNoteOptional'))}
      {open && <p className="text-xs text-muted-foreground">{t('qtConvertHint')}</p>}
      {open && (
        <div className="flex gap-2">
          <button type="submit" className="flex-1 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={save.isPending}>{t('actionSave')}</button>
          <button type="button" className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-red-600 disabled:opacity-50" disabled={cancel.isPending}
            onClick={async () => { if (await confirmDialog(t('qtCancelConfirm'), { confirmLabel: t('qtCancel'), cancelLabel: t('bmCancelKeep'), danger: true })) cancel.mutate() }}>{t('qtCancel')}</button>
        </div>
      )}
    </Form>
  )
}
