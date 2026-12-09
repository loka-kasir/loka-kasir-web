import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import NumericInput from '@/components/ui/NumericInput'
import { getSalesChannels, saveSalesChannel, type ChannelSetting } from '@/api/storeSettings'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'

const inputCls = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'
const LABEL: Record<string, string> = { GOFOOD: 'GoFood', GRABFOOD: 'GrabFood', SHOPEEFOOD: 'ShopeeFood' }

/** Kanal ojol — padanan Kanal Penjualan di aplikasi: nyalakan kanal, markup
 *  harga, pembulatan, dan komisi aplikator. Harga khusus per produk tetap
 *  diatur dari aplikasi. */
export default function SalesChannelsPage() {
  const { data } = useQuery({ queryKey: ['sales-channels'], queryFn: getSalesChannels })
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('scTitle')} subtitle={t('scHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4 max-w-3xl">
        {!data ? <p className="text-sm text-muted-foreground">{t('loading')}</p> : data.map(c => <ChannelCard key={c.channel} setting={c} />)}
      </div>
    </div>
  )
}

function ChannelCard({ setting }: { setting: ChannelSetting }) {
  const qc = useQueryClient()
  const [form, setForm] = useState(setting)
  const save = useMutation({
    mutationFn: () => saveSalesChannel({ channel: form.channel, enabled: form.enabled, markup_percent: form.markup_percent,
      commission_percent: form.commission_percent, round_to: form.round_to }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['sales-channels'] }); toast.success(t('saved')) },
    onError: e => toast.error(getErrorMessage(e)),
  })
  const num = (k: 'markup_percent' | 'commission_percent' | 'round_to', label: string) => (
    <label className="block text-xs font-semibold text-muted-foreground">{label}
      <NumericInput type="number" min={0} step="any" className={`${inputCls} mt-1`} value={form[k]} onChange={e => setForm(f => ({ ...f, [k]: Number(e.target.value) }))} />
    </label>
  )
  return (
    <section className="rounded-xl border border-border bg-card p-4 space-y-3" data-channel={setting.channel}>
      <label className="flex items-center gap-2 font-semibold">
        <input type="checkbox" checked={form.enabled} onChange={e => setForm(f => ({ ...f, enabled: e.target.checked }))} />
        {LABEL[setting.channel] ?? setting.channel}
      </label>
      <div className="grid gap-3 md:grid-cols-3">
        {num('markup_percent', t('scMarkup'))}
        {num('round_to', t('scRound'))}
        {num('commission_percent', t('scCommission'))}
      </div>
      {(setting.prices?.length ?? 0) > 0 && <p className="text-xs text-muted-foreground">{t('scOverrides', { n: setting.prices!.length })}</p>}
      <button type="button" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={save.isPending} onClick={() => save.mutate()}>{t('actionSave')}</button>
    </section>
  )
}
