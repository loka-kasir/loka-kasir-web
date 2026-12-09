import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Modal from '@/components/ui/Modal'
import NumericInput from '@/components/ui/NumericInput'
import { adjustPackageBalance, getCreditPackages, getPackageBalances, type CreditKind } from '@/api/storeSettings'
import { getErrorMessage, toTitleCase } from '@/lib/utils'
import { t } from '@/lib/i18n'

const inputCls = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'

/** Saldo sesi (salon) atau jam (rental) seorang pelanggan, dengan
 *  penyesuaian manual — sama dengan kartu saldo di detail pelanggan aplikasi. */
export default function PackageBalancesModal({ kind, customerId, customerName, onClose }: {
  kind: CreditKind; customerId: string; customerName: string; onClose: () => void
}) {
  const qc = useQueryClient()
  const key = ['package-balances', kind, customerId]
  const { data: balances = [] } = useQuery({ queryKey: key, queryFn: () => getPackageBalances(kind, customerId) })
  const { data: packages = [] } = useQuery({ queryKey: ['credit-packages', kind], queryFn: () => getCreditPackages(kind) })
  const targets = [...new Map(packages.map(p => [p.target_id, p.target_name])).entries()]
  const [productId, setProductId] = useState('')
  const [amount, setAmount] = useState(0)
  const [note, setNote] = useState('')
  const adjust = useMutation({
    mutationFn: () => adjustPackageBalance(kind, customerId, productId, amount, note.trim() || null),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: key }); toast.success(t('saved')); setAmount(0); setNote('') },
    onError: e => toast.error(getErrorMessage(e)),
  })
  const unit = (n: number) => kind === 'session' ? t('cpSessions', { n }) : t('cpMinutes', { n })
  return (
    <Modal open onClose={onClose} title={`${kind === 'session' ? t('pbSessionTitle') : t('pbTimeTitle')} · ${toTitleCase(customerName)}`} size="sm">
      <div className="space-y-4">
        <ul className="divide-y divide-border rounded-lg border border-border text-sm">
          {balances.length === 0 && <li className="px-3 py-2 text-muted-foreground">{t('pbEmpty')}</li>}
          {balances.map(b => <li key={b.product_id} className="flex justify-between px-3 py-2"><span>{toTitleCase(b.product_name)}</span><span className="font-semibold">{unit(b.amount)}</span></li>)}
        </ul>
        <div className="space-y-2 rounded-lg border border-border p-3">
          <p className="text-xs font-semibold text-muted-foreground">{t('pbAdjust')}</p>
          <select className={inputCls} value={productId} onChange={e => setProductId(e.target.value)}>
            <option value="">–</option>
            {targets.map(([id, name]) => <option key={id} value={id}>{toTitleCase(name)}</option>)}
          </select>
          <NumericInput type="number" className={inputCls} value={amount} onChange={e => setAmount(Number(e.target.value))} />
          <p className="text-xs text-muted-foreground">{t('pbAdjustHint')}</p>
          <input className={inputCls} placeholder={t('gmNoteOptional')} value={note} onChange={e => setNote(e.target.value)} />
          <button type="button" className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            disabled={adjust.isPending || !productId || amount === 0} onClick={() => adjust.mutate()}>{t('actionSave')}</button>
        </div>
      </div>
    </Modal>
  )
}
