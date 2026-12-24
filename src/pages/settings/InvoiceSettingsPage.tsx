import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import Form from '@/components/ui/Form'
import NumericInput from '@/components/ui/NumericInput'
import OutletRequiredState from '@/components/ui/OutletRequiredState'
import {
  copyInvoiceSettingsToAll, getInvoiceSettings, removeInvoiceLogo, saveInvoiceSettings, uploadInvoiceLogo,
  type InvoiceSettings, type InvoiceSettingsInput,
} from '@/api/storeSettings'
import { useOutletStore } from '@/store/outletStore'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'

const inputCls = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'
const btn = 'rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50'

/** Faktur & surat jalan per outlet — padanan Pengaturan Faktur di aplikasi. */
export default function InvoiceSettingsPage() {
  const outletId = useOutletStore(s => s.selected?.id) ?? ''
  const { data } = useQuery({ queryKey: ['invoice-settings', outletId], queryFn: () => getInvoiceSettings(outletId), enabled: !!outletId })
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('invSetTitle')} subtitle={t('invSetHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        {!outletId ? <OutletRequiredState /> : data ? <InvoiceForm key={outletId} outletId={outletId} data={data} /> : <p className="text-sm text-muted-foreground">{t('loading')}</p>}
      </div>
    </div>
  )
}

function InvoiceForm({ outletId, data }: { outletId: string; data: InvoiceSettings }) {
  const qc = useQueryClient()
  const [form, setForm] = useState<InvoiceSettingsInput>({
    show_logo: data.show_logo, logo_size: data.logo_size || 'medium', header_text: data.header_text, footer_text: data.footer_text,
    show_item_codes: data.show_item_codes, show_after_payment: data.show_after_payment, number_format: data.number_format,
    payment_terms_days: data.payment_terms_days, seller_tax_id: data.seller_tax_id,
  })
  const set = <K extends keyof InvoiceSettingsInput>(k: K, v: InvoiceSettingsInput[K]) => setForm(f => ({ ...f, [k]: v }))
  const refresh = () => void qc.invalidateQueries({ queryKey: ['invoice-settings', outletId] })
  const fail = (e: unknown) => toast.error(getErrorMessage(e))
  const save = useMutation({ mutationFn: () => saveInvoiceSettings(outletId, form), onSuccess: () => { refresh(); toast.success(t('saved')) }, onError: fail })
  const copyAll = useMutation({ mutationFn: () => copyInvoiceSettingsToAll(outletId), onSuccess: () => toast.success(t('invSetCopied')), onError: fail })
  const logo = useMutation({
    mutationFn: async (file: File | null) => {
      if (!file) return removeInvoiceLogo(outletId)
      const b64 = await new Promise<string>((resolve, reject) => {
        const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file)
      })
      return uploadInvoiceLogo(outletId, b64)
    },
    onSuccess: () => { refresh(); toast.success(t('saved')) },
    onError: fail,
  })
  const check = (k: 'show_item_codes' | 'show_after_payment', label: string) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!form[k]} onChange={e => set(k, e.target.checked)} />{label}</label>
  )
  return (
    <Form onSubmit={e => { e.preventDefault(); save.mutate() }} className="max-w-2xl space-y-5">
      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <p className="font-semibold">{t('invSetLogo')}</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.show_logo ?? true} onChange={e => set('show_logo', e.target.checked)} />{t('invSetShowLogo')}
        </label>
        {data.logo_url && <img src={data.logo_url} alt="" className="h-16 rounded border border-border object-contain" />}
        <div className="flex flex-wrap items-center gap-2">
          <input type="file" accept="image/png,image/jpeg" className="text-sm" onChange={e => { const f = e.target.files?.[0]; if (f) logo.mutate(f) }} />
          {data.logo_url && <button type="button" className={btn} onClick={() => logo.mutate(null)}>{t('invSetRemoveLogo')}</button>}
          <select className={`${inputCls} max-w-40`} value={form.logo_size} onChange={e => set('logo_size', e.target.value)}>
            {(['small', 'medium', 'large'] as const).map(s => <option key={s} value={s}>{t(`invSetSize_${s}`)}</option>)}
          </select>
        </div>
      </section>
      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <label className="block text-xs font-semibold text-muted-foreground">{t('invSetHeader')}
          <textarea rows={2} className={`${inputCls} mt-1`} value={form.header_text} onChange={e => set('header_text', e.target.value)} />
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">{t('invSetFooter')}
          <textarea rows={3} className={`${inputCls} mt-1`} value={form.footer_text} onChange={e => set('footer_text', e.target.value)} />
        </label>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="block text-xs font-semibold text-muted-foreground">{t('invSetNumberFormat')}
            <input className={`${inputCls} mt-1`} placeholder="{NO}/INV/{MM}/{YY}" value={form.number_format} onChange={e => set('number_format', e.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-muted-foreground">{t('invSetTerms')}
            <NumericInput type="number" min={0} max={365} className={`${inputCls} mt-1`} value={form.payment_terms_days} onChange={e => set('payment_terms_days', Number(e.target.value))} />
          </label>
          <label className="block text-xs font-semibold text-muted-foreground">{t('invSetTaxId')}
            <input className={`${inputCls} mt-1`} value={form.seller_tax_id} onChange={e => set('seller_tax_id', e.target.value)} />
          </label>
        </div>
        {check('show_item_codes', t('invSetItemCodes'))}
        {check('show_after_payment', t('invSetAfterPayment'))}
      </section>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={save.isPending}>{t('actionSave')}</button>
        <button type="button" className={btn} disabled={copyAll.isPending} onClick={async () => { if (await confirmDialog(t('invSetCopyConfirm'), { confirmLabel: t('invSetCopyAll') })) copyAll.mutate() }}>{t('invSetCopyAll')}</button>
      </div>
    </Form>
  )
}
