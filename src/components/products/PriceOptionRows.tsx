import { Plus, X } from '@/components/icons/loka'
import NumericInput from '@/components/ui/NumericInput'
import { t } from '@/lib/i18n'
import { MAX_PRICE_OPTIONS, MAX_PRICE_OPTION_LABEL, type PriceOptionRow } from '@/lib/priceOptions'

/** Penyunting "harga lain": nama harga → harga, dipilih kasir saat transaksi. */
export default function PriceOptionRows({ rows, onChange, unitLabel }: {
  rows: PriceOptionRow[]
  onChange: (rows: PriceOptionRow[]) => void
  /** "pcs", atau satuan jual barang terukur ("kg", "ons", ...). */
  unitLabel: string
}) {
  const input = 'w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500'
  const set = (i: number, patch: Partial<PriceOptionRow>) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  return (
    <div className="space-y-2">
      <div>
        <p className="text-xs font-medium text-foreground">{t('priceOptionTitle')}</p>
        <p className="text-xs text-muted-foreground">{t('priceOptionHint')}</p>
      </div>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 items-center">
          <input type="text" value={r.label} maxLength={MAX_PRICE_OPTION_LABEL}
            onChange={(e) => set(i, { label: e.target.value })}
            aria-label={t('priceOptionLabel')}
            placeholder={t('priceOptionLabel')}
            className={input} />
          <NumericInput type="number" min={0} step="any" value={r.price}
            onChange={(e) => set(i, { price: e.target.value })}
            aria-label={t('priceOptionPrice', { unit: unitLabel })}
            placeholder={t('priceOptionPrice', { unit: unitLabel })}
            className={input} />
          <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))}
            aria-label={t('priceOptionRemove')}
            className="p-1 text-muted-foreground hover:text-red-500 transition">
            <X size={14} />
          </button>
        </div>
      ))}
      {rows.length < MAX_PRICE_OPTIONS && (
        <button type="button" onClick={() => onChange([...rows, { label: '', price: '' }])}
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
          <Plus size={13} />{t('priceOptionAdd')}
        </button>
      )}
    </div>
  )
}
