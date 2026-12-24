import { Check, Crown } from '@/components/icons/loka'
import { useSubscriptionPrices } from '@/hooks/useSubscriptionPrices'
import { formatMoneyIn, minorToMajor } from '@/lib/money'
import { t } from '@/lib/i18n'
import type { ProrataPreview, UserQuota } from '@/types'
import type { BillingCycle } from './BillingToggle'

const proFeatures = () => [
  t('planFeatRegisterApp'),
  t('planFeatCustomerStaff'),
  t('uqPlanFeature'),
  t('planFeatTxReports'),
  t('planFeatMultiOutlet'),
  t('planFeatAdvStockPro'),
  t('planFeatFullAnalytics'),
  t('planFeatCostAndLoyalty'),
  t('planFeatFreeDigitalReceipt'),
]

interface ProPlanCardProps {
  billingCycle: BillingCycle
  isCurrent: boolean
  isLoading: boolean
  onUpgrade: () => void
  preview?: ProrataPreview | null
  userQuota?: UserQuota | null
}

export function ProPlanCard({ billingCycle, isCurrent, isLoading, onUpgrade, preview, userQuota }: ProPlanCardProps) {
  const prices = useSubscriptionPrices()
  const plan = billingCycle === 'yearly'
      ? 'pro-yearly'
      : 'pro'
  const durationMonths = billingCycle === 'yearly' ? 12 : 1
  const price = prices.priceOf(plan)
  const suffix = billingCycle === 'yearly' ? t('planPerYear') : t('planPerMonth')
  const displayPrice = price
    ? formatMoneyIn(minorToMajor(price.display_amount, price.display_currency), price.display_currency)
    : ''

  const extraUsers = preview?.extra_users ?? userQuota?.extra_users ?? 0
  const extraUnitPrice = preview?.extra_user_monthly_price || userQuota?.extra_user_monthly_price || 5000
  const extraCharge = preview?.extra_user_charge ?? (extraUsers > 0 ? extraUsers * extraUnitPrice * durationMonths : 0)
  const totalPayableIdr = preview?.amount_to_pay ?? ((price?.charge_amount ?? 0) + extraCharge)

  return (
    <div className="relative rounded-3xl bg-blue-600 p-6 text-white md:p-8">

      <div className="grid gap-7 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:gap-8">
        <div className="flex flex-col md:border-r md:border-white/20 md:pr-8">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/15">
              <Crown size={18} className="text-white" />
            </div>
            <span className="text-xl font-semibold text-white">Pro</span>
            <span className="ml-auto rounded-md bg-blue-800 px-2 py-0.5 text-xs font-medium text-white">{t('planRecommended')}</span>
          </div>

          <div className="flex flex-wrap items-baseline gap-1.5">
            <p className="text-3xl font-semibold tracking-tight tabular-nums md:text-4xl">{displayPrice}</p>
            <span className="text-sm text-white/90">{suffix}</span>
          </div>
          <p className="mt-1 text-sm text-white/90">{t('planForOneBusiness')}</p>
          <p className="mt-4 text-sm leading-relaxed text-blue-100">
            {t('planInfrastructureIncluded')}
          </p>

          {extraUsers > 0 && extraCharge > 0 && (
            <div className="mt-4 rounded-xl bg-white/10 ring-1 ring-white/20 p-3 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2 font-semibold text-amber-200">
                <span>
                  {t('uqExtraBreakdown', {
                    extra: extraUsers,
                    months: durationMonths,
                    unitPrice: formatMoneyIn(extraUnitPrice, 'IDR'),
                  })}
                </span>
                <span>+{formatMoneyIn(extraCharge, 'IDR')}</span>
              </div>
              <p className="text-blue-100">
                {t('uqExtraTotalNote', {
                  total: formatMoneyIn(totalPayableIdr, 'IDR'),
                  extra: extraUsers,
                })}
              </p>
            </div>
          )}

          <button
            onClick={onUpgrade}
            disabled={isCurrent || isLoading}
            className={`mt-6 w-full rounded-xl py-3 text-sm font-semibold transition-colors md:mt-auto ${
              isCurrent
                ? 'bg-white/20 text-white/60 cursor-default'
                : 'bg-white text-blue-700 hover:bg-white/90'
            }`}
          >
            {isLoading ? t('processing') : isCurrent ? t('planActive') : t('planChoosePro')}
          </button>
        </div>

        <div className="grid content-start gap-x-6 gap-y-3 sm:grid-cols-2">
          {proFeatures().map((feature) => (
            <div key={feature} className="flex items-start gap-2.5 text-sm leading-relaxed text-white">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-blue-100">
                <Check size={13} strokeWidth={2.5} />
              </span>
              <span>{feature}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
