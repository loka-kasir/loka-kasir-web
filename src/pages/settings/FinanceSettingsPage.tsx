import { parseNumericInput, validNumericInput } from '@/lib/materialUnits'
import NumericInput from '@/components/ui/NumericInput'
import { useState, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Calculator, Money as DollarSign, Target, TrendingUp, ArrowRight } from '@/components/icons/loka'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { getBusinessOpex, upsertBusinessOpex } from '@/api/businessOpex'
import { formatCurrency, getErrorMessage } from '@/lib/utils'
import type { BusinessOpex } from '@/types'
import { activeMoney, formatNumber } from '@/lib/money'
import { t } from '@/lib/i18n'

// Using key={opex?.id} on this component forces a remount when server data
// arrives, so useState initializers run exactly once with the real values.
function OpexForm({ initialOpex }: { initialOpex?: BusinessOpex }) {
  const fieldId = useId()
  const qc = useQueryClient()
  const [fixedCosts, setFixedCosts] = useState(String(initialOpex?.monthly_fixed_costs ?? 0))
  const [salesVolume, setSalesVolume] = useState(String(initialOpex?.target_sales_volume ?? 1))
  const [margin, setMargin] = useState(String(initialOpex?.default_margin ?? 20))

  const saveMut = useMutation({
    mutationFn: () =>
      upsertBusinessOpex({
        monthly_fixed_costs: parseNumericInput(fixedCosts),
        target_sales_volume: parseNumericInput(salesVolume),
        default_margin: parseNumericInput(margin),
      }),
    onSuccess: () => {
      toast.success(t('financeSaved'))
      qc.invalidateQueries({ queryKey: ['business-opex'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  // Isian kosong/tidak sah memberi NaN, dan volume 0 membuat pembagian tak
  // hingga — simulasi jangan sampai menampilkan "NaN"/"∞" ke pengguna.
  const fixedCostsNum = parseNumericInput(fixedCosts) || 0
  const salesVolumeNum = parseNumericInput(salesVolume) || 0
  const marginNum = parseFloat(margin) || 0

  const overheadPerItem = salesVolumeNum > 0 ? fixedCostsNum / salesVolumeNum : 0
  // Example: a product with HPP bahan = 10.000
  const exampleHPP = 10_000
  const exampleCOGS = exampleHPP + overheadPerItem
  const examplePrice = Math.round(exampleCOGS * (1 + marginNum / 100) / 100) * 100

  return (
    // Simulasi harga berdiri di samping isiannya, bukan di bawahnya: angka biaya
    // tetap dan target margin baru berarti setelah terlihat efeknya pada saran
    // harga jual, dan menggulir untuk melihat akibat dari angka yang baru saja
    // diketik memutus hubungan sebab-akibat itu. Tombol simpan jatuh ke bawah
    // kolom isian karena grid mengalirkannya ke baris berikutnya.
    <div className="space-y-6 lg:grid lg:grid-cols-2 lg:gap-6 lg:space-y-0 lg:items-start">
      {/* Fields */}
      <div className="space-y-5">
        <div>
          <label htmlFor={`${fieldId}-1`} className="block text-sm font-medium text-foreground mb-1">
            <span className="flex items-center gap-1.5">
              <DollarSign size={14} className="text-muted-foreground" />
              {t('financeFixedCostsLabel', { currency: activeMoney().currency })}
            </span>
          </label>
          <NumericInput id={`${fieldId}-1`}
            type="number"
            min="0" step="any"
            className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder={t('financeFixedExample')}
            value={fixedCosts}
            onChange={e => setFixedCosts(e.target.value)}
          />
          <p className="text-xs text-muted-foreground mt-1">{t('financeFixedHint')}</p>
        </div>

        <div>
          <label htmlFor={`${fieldId}-2`} className="block text-sm font-medium text-foreground mb-1">
            <span className="flex items-center gap-1.5">
              <Target size={14} className="text-muted-foreground" />
              {t('financeSalesVolumeLabel')}
            </span>
          </label>
          <NumericInput id={`${fieldId}-2`}
            type="number"
            min="1"
            className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder={t('financeVolumeExample')}
            value={salesVolume}
            onChange={e => setSalesVolume(e.target.value)}
          />
          <p className="text-xs text-muted-foreground mt-1">{t('financeVolumeHint')}</p>
        </div>

        <div>
          <label htmlFor={`${fieldId}-margin`} className="block text-sm font-medium text-foreground mb-1">
            <span className="flex items-center gap-1.5">
              <TrendingUp size={14} className="text-muted-foreground" />
              {t('financeMarginLabel')}
            </span>
          </label>
          <div className="flex items-center gap-3">
            <input
              id={`${fieldId}-margin`} type="range"
              min="0"
              max="100"
              step="1"
              className="flex-1 accent-blue-600"
              value={margin}
              onChange={e => setMargin(e.target.value)}
            />
            <div className="flex items-center border border-border rounded-lg overflow-hidden">
              <NumericInput
                type="number"
                min="0"
                max="100"
                step="any"
                className="w-16 px-2 py-2 text-sm text-center focus:outline-none"
                value={margin}
                onChange={e => setMargin(e.target.value)}
              />
              <span className="px-2 py-2 text-sm text-muted-foreground bg-muted border-l border-border">%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Live formula breakdown */}
      <div className="bg-blue-50 dark:bg-blue-500/10 rounded-xl border border-blue-100 dark:border-blue-500/30 p-4 space-y-3">
        <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
          <Calculator size={13} /> {t('financeSimTitle', { hpp: formatCurrency(exampleHPP) })}
        </p>

        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>{t('priceMaterialCost')}</span>
            <span className="font-semibold">{formatCurrency(exampleHPP)}</span>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>
              {t('financeOverheadPerItem', {
                total: formatCurrency(fixedCostsNum),
                count: formatNumber(salesVolumeNum),
              })}
            </span>
            <span className="font-semibold">{formatCurrency(overheadPerItem)}</span>
          </div>
          <div className="border-t border-blue-200 dark:border-blue-500/20 pt-2 flex items-center justify-between text-foreground">
            <span className="font-medium">{t('profitTotalCost')}</span>
            <span className="font-semibold">{formatCurrency(exampleCOGS)}</span>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>{t('financeMarginRow', { pct: marginNum })}</span>
            <span className="font-semibold">+{formatCurrency(exampleCOGS * marginNum / 100)}</span>
          </div>
          <div className="bg-blue-100 dark:bg-blue-500/15 rounded-lg px-3 py-2 flex items-center justify-between">
            <span className="font-semibold text-blue-700 dark:text-blue-400 flex items-center gap-1">
              <ArrowRight size={12} /> {t('navPricing')}
            </span>
            <span className="font-semibold text-blue-700 dark:text-blue-400 text-base">{formatCurrency(examplePrice)}</span>
          </div>
        </div>
      </div>

      <button
        onClick={() => saveMut.mutate()}
        disabled={saveMut.isPending || !(validNumericInput(fixedCosts) && validNumericInput(salesVolume, 0, true) && Number.isInteger(parseNumericInput(salesVolume)) && validNumericInput(margin) && parseNumericInput(margin) <= 100)}
        className="w-full bg-blue-600 text-white py-2.5 rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 transition-colors"
      >
        {saveMut.isPending ? t('saving') : t('financeSaveSettings')}
      </button>
    </div>
  )
}

export default function FinanceSettingsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['business-opex'],
    queryFn: getBusinessOpex,
  })

  const opex = data?.data?.data

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('financePageTitle')} subtitle={t('financePageSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto">

      <div className="p-6">
        <div className="space-y-5">
          {/* Page description */}
          <div className="bg-card rounded-xl border border-border p-5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-500/15 flex items-center justify-center shrink-0">
                <Calculator size={18} className="text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-foreground">{t('financeOpexSection')}</h2>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  {t('financeOpexBody', { feature: t('financeAutoPricing') })}
                </p>
              </div>
            </div>
          </div>

          {/* Form card */}
          <div className="bg-card rounded-xl border border-border p-5">
            {isLoading ? (
              <div className="space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="h-4 bg-muted rounded animate-pulse w-40" />
                    <div className="h-10 bg-muted rounded-lg animate-pulse" />
                  </div>
                ))}
              </div>
            ) : (
              <OpexForm key={opex?.id ?? 'new'} initialOpex={opex} />
            )}
          </div>
        </div>
      </div>
      </div>
    </div>
  )
}
