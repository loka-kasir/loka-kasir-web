import { Check } from '@/components/icons/loka'
import { t } from '@/lib/i18n'

export type BillingCycle = 'monthly' | 'yearly'

interface BillingToggleProps {
  value: BillingCycle
  onChange: (v: BillingCycle) => void
}

export default function BillingToggle({ value, onChange }: BillingToggleProps) {
  return (
    <div
      className="mx-auto grid w-full max-w-2xl gap-3 sm:grid-cols-2"
      role="group"
      aria-label={t('planBillingToggle')}
    >
      {([
        ['monthly', t('planMonthly'), t('planMonthlyPaymentHint'), null],
        ['yearly', t('planYearly'), t('planYearlyPaymentHint'), t('planSaveFifteen')],
      ] as const).map(([cycle, label, hint, badge]) => {
        const selected = value === cycle
        return (
        <button
          key={cycle}
          type="button"
          onClick={() => onChange(cycle)}
          aria-pressed={selected}
          className={`relative flex min-h-24 items-start gap-3 rounded-2xl border-2 p-4 text-left transition-colors ${
            selected
              ? 'border-primary bg-primary-subtle text-foreground'
              : 'border-border bg-card text-foreground hover:border-blue-300 hover:bg-blue-50/50 dark:hover:bg-blue-500/5'
          }`}
        >
          <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
            selected ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40 text-transparent'
          }`}>
            <Check size={12} strokeWidth={3} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold">{label}</span>
              {badge && (
                <span className="rounded-md bg-success-subtle px-1.5 py-0.5 text-[11px] font-semibold text-success">
                  {badge}
                </span>
              )}
            </span>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
              {hint}
            </span>
          </span>
        </button>
        )
      })}
    </div>
  )
}
