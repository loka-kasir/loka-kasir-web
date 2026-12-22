import { useEffect, useRef } from 'react'
import { BookCheck as BookOpenCheck } from '@/components/icons/loka'
import { useAccountingAddon } from '@/hooks/useAccountingAddon'
import { useSubscriptionPrices } from '@/hooks/useSubscriptionPrices'
import { ACCOUNTING_ADDON_PLAN, ACCOUNTING_ADDON_YEARLY_PLAN } from '@/api/accountingAddon'
import { t } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import Badge from '@/components/ui/Badge'

/**
 * Add-on Akuntansi di halaman Langganan: Daftar Perkiraan, Jurnal, Buku
 * Besar, Neraca Saldo, Laba Rugi & Neraca. Dibayar lewat tagihan Duitku yang
 * sama dengan Pro; pembelian saat masih aktif memperpanjang dari ujung masa.
 */
export default function AccountingAddonSection({ onBuy, busy }: {
  onBuy: (plan: string, title: string) => void
  busy: boolean
}) {
  const { data } = useAccountingAddon()
  const prices = useSubscriptionPrices()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (data && window.location.hash === '#accounting-addon') ref.current?.scrollIntoView({ behavior: 'smooth' })
  }, [data])
  if (!data) return null

  // Akun demo sudah termasuk semuanya: tidak ada yang perlu dibeli.
  const demo = data.active && data.source === 'demo'
  const paidOrFree = !data.trial && data.active && !!data.active_until
  const status = demo
    ? t('accAddonStatusDemo')
    : data.trial
    ? t('accAddonStatusTrial')
    : paidOrFree
      ? data.source === 'grandfather'
        ? t('accAddonStatusFree', { date: formatDate(data.active_until!) })
        : t('accAddonStatusUntil', { date: formatDate(data.active_until!) })
      : data.lapsed
        ? t('accAddonStatusLapsed', { date: data.active_until ? formatDate(data.active_until) : '-' })
        : t('accAddonStatusNone')
  const plans = [
    { plan: ACCOUNTING_ADDON_PLAN, label: t('gqMonthly'), price: prices.displayOf(ACCOUNTING_ADDON_PLAN), per: 'accAddonPerMonth' as const },
    { plan: ACCOUNTING_ADDON_YEARLY_PLAN, label: t('gqYearly'), price: prices.displayOf(ACCOUNTING_ADDON_YEARLY_PLAN), per: 'accAddonPerYear' as const },
  ]

  return (
    <div id="accounting-addon" ref={ref} className="bg-card rounded-2xl border border-border p-5 space-y-4 scroll-mt-20">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center shrink-0">
          <BookOpenCheck size={18} />
        </div>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-foreground">{t('accAddonTitle')}</h2>
            {data.active && !data.trial && <Badge variant="blue">{t('accAddonActive')}</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">{t('accAddonPitch')}</p>
          <p className="text-sm text-foreground">{status}</p>
        </div>
      </div>
      {!demo && <div className="grid gap-3 sm:grid-cols-2">
        {plans.map((p) => (
          <div key={p.plan} className="rounded-xl border border-border p-4 space-y-2">
            <p className="font-semibold text-foreground">{p.label}</p>
            {p.price && <p className="text-sm text-muted-foreground">{t(p.per, { price: p.price })}</p>}
            <Button type="button" size="sm" className="w-full" disabled={busy || !p.price}
              variant={paidOrFree ? 'outline' : 'default'}
              onClick={() => onBuy(p.plan, t('accAddonPayTitle', { period: p.label }))}>
              {paidOrFree ? t('accAddonExtend') : t('accAddonBuy')}
            </Button>
          </div>
        ))}
      </div>}
    </div>
  )
}
