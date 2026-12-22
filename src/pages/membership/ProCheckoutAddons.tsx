import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, Check, Plus, Store, Users, X } from '@/components/icons/loka'
import { getMemberQuota, type MemberQuotaOffer } from '@/api/gymQuota'
import { useAccountingAddon } from '@/hooks/useAccountingAddon'
import { useSubscriptionPrices } from '@/hooks/useSubscriptionPrices'
import { t } from '@/lib/i18n'
import { formatMoneyIn } from '@/lib/money'
import { cn, formatDate } from '@/lib/utils'
import type { Outlet } from '@/types'
import type { ProCheckoutCart } from './proCheckoutCart'

const isMembershipVertical = (code: string) => ['GYM', 'RENANG'].includes(code.toUpperCase())

/**
 * Daftar tambahan opsional di checkout Pro: outlet tambahan (ikut diperpanjang
 * otomatis, bisa dilepas, plus outlet baru), kuota member aktif (usaha gym),
 * dan add-on Akuntansi. Semua harga per periode paket yang dipilih.
 */
export default function ProCheckoutAddons({ yearly, addOnOutlets, verticalCode, onChange }: {
  yearly: boolean
  /** Outlet ke-2 dst. (outlet pertama sudah termasuk Pro). */
  addOnOutlets: Outlet[]
  verticalCode: string
  onChange: (cart: ProCheckoutCart) => void
}) {
  const prices = useSubscriptionPrices()
  const acc = useAccountingAddon()
  const isGym = isMembershipVertical(verticalCode)
  const quota = useQuery({
    queryKey: ['gym-member-quota'],
    queryFn: async () => (await getMemberQuota()).data.data,
    retry: false,
    enabled: isGym,
  })

  // null = belum disentuh pemilik: pilihan awal mengikuti yang sudah dipakai
  // (add-on Akuntansi berbayar & tingkat kuota member yang sedang aktif ikut
  // diteruskan). Sekali diketuk, pilihan pemilik yang berlaku.
  const [accountingChoice, setAccounting] = useState<boolean | null>(null)
  const [memberChoice, setMemberTier] = useState<string | null | undefined>(undefined)
  const [outletIds, setOutletIds] = useState<string[]>(() => addOnOutlets.map((o) => o.id))
  const [newOutlets, setNewOutlets] = useState<string[]>([])
  const [draft, setDraft] = useState('')

  const a = acc.data
  const accounting = accountingChoice ?? !!(a && a.active && !a.trial && a.source === 'paid')
  const offers: MemberQuotaOffer[] = quota.data?.offers ?? []
  const currentTier = quota.data?.quota.tier ?? null
  const memberTier =
    memberChoice !== undefined ? memberChoice : currentTier && offers.some((o) => o.plan === currentTier) ? currentTier : null

  const chargeOf = (plan: string) => prices.priceOf(plan)?.charge_amount
  const outletPrice = chargeOf(yearly ? 'outlet-yearly' : 'outlet')
  const accPrice = chargeOf(yearly ? 'accounting-yearly' : 'accounting')
  const offerPrice = (o: MemberQuotaOffer) =>
    (yearly ? o.yearly_price ?? chargeOf(o.yearly_plan) : o.monthly_price ?? chargeOf(o.plan)) ?? null
  const tierLabel = (o: MemberQuotaOffer) => (o.limit === 0 ? t('gqUnlimited') : t('gqMembers', { count: o.limit }))
  const money = (n: number) => formatMoneyIn(n, 'IDR')
  const period = (n: number) => `${money(n)} / ${yearly ? t('planYearly') : t('planMonthly')}`

  const selectedOffer = offers.find((o) => o.plan === memberTier) ?? null
  useEffect(() => {
    onChange({
      accounting,
      accountingPrice: accPrice ?? 0,
      memberTier: selectedOffer?.plan ?? null,
      memberLabel: selectedOffer ? tierLabel(selectedOffer) : '',
      memberPrice: selectedOffer ? offerPrice(selectedOffer) ?? 0 : 0,
      outletIds,
      newOutletNames: newOutlets,
      outletPrice: outletPrice ?? 0,
    })
    // onChange dari induk sengaja tidak ikut: hanya pilihan & harga yang memicu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounting, accPrice, selectedOffer?.plan, outletIds, newOutlets, outletPrice, yearly])

  const addDraft = () => {
    const name = draft.trim()
    if (!name) return
    setNewOutlets((list) => [...list, name])
    setDraft('')
  }
  const toggleOutlet = (id: string) =>
    setOutletIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))

  const outletCount = outletIds.length + newOutlets.length
  const tile = (selected: boolean) =>
    cn('rounded-xl border p-3.5 space-y-2.5 transition', selected ? 'border-blue-400 bg-blue-50/40 dark:bg-blue-500/5' : 'border-border')

  return (
    <div className="space-y-2.5" data-testid="pro-checkout-addons">
      <div>
        <p className="text-sm font-semibold text-foreground">{t('coAddonsTitle')}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{t('coAddonsHint')}</p>
      </div>

      {outletPrice != null && (
        <div className={tile(outletCount > 0)}>
          <div className="flex items-start gap-2">
            <Store size={16} className={cn('mt-0.5 shrink-0', outletCount > 0 ? 'text-blue-600' : 'text-muted-foreground')} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">{t('coOutletsTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('coPerOutlet', { price: period(outletPrice) })}</p>
            </div>
            {outletCount > 0 && (
              <span className="text-sm font-semibold text-blue-700 dark:text-blue-300">+{money(outletCount * outletPrice)}</span>
            )}
          </div>
          {addOnOutlets.map((o) => {
            const active = o.subscription_status === 'active' || o.subscription_status === 'trial'
            return (
              <label key={o.id} className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-blue-600"
                  checked={outletIds.includes(o.id)}
                  onChange={() => toggleOutlet(o.id)}
                  aria-label={o.name}
                />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm text-foreground truncate">{o.name}</span>
                  <span className={cn('block text-xs', active ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-400')}>
                    {active && o.subscription_end_date
                      ? t('coOutletActiveUntil', { date: formatDate(o.subscription_end_date) })
                      : t('coOutletInactive')}
                  </span>
                </span>
              </label>
            )
          })}
          {newOutlets.map((name, i) => (
            <div key={`${name}-${i}`} className="flex items-center gap-2.5">
              <Plus size={15} className="text-blue-600 shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block text-sm text-foreground truncate">{name}</span>
                <span className="block text-xs text-blue-600 dark:text-blue-400">{t('coOutletNewTag')}</span>
              </span>
              <button
                type="button"
                aria-label={t('actionDelete')}
                onClick={() => setNewOutlets((list) => list.filter((_, j) => j !== i))}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X size={14} />
              </button>
            </div>
          ))}
          <div className="flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDraft() } }}
              placeholder={t('coOutletNewHint')}
              className="flex-1 min-w-0 px-3 py-1.5 text-sm rounded-lg border border-border bg-card focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            <button
              type="button"
              onClick={addDraft}
              disabled={!draft.trim()}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border hover:bg-muted disabled:opacity-40"
            >
              {t('coOutletAdd')}
            </button>
          </div>
        </div>
      )}

      {isGym && offers.length > 0 && (
        <div className={tile(!!memberTier)}>
          <div className="flex items-start gap-2">
            <Users size={16} className={cn('mt-0.5 shrink-0', memberTier ? 'text-blue-600' : 'text-muted-foreground')} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">{t('coMembersTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('coMembersSub', { base: quota.data?.base_limit ?? 50 })}</p>
            </div>
            {selectedOffer && (
              <span className="text-sm font-semibold text-blue-700 dark:text-blue-300">+{money(offerPrice(selectedOffer) ?? 0)}</span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setMemberTier(null)}
              className={cn('px-2.5 py-1 rounded-lg text-xs font-semibold border transition', !memberTier ? 'bg-blue-600 text-white border-blue-600' : 'bg-card text-foreground border-border hover:bg-muted')}
            >
              {t('coMembersNone')}
            </button>
            {offers.map((o) => {
              const price = offerPrice(o)
              if (price == null) return null
              return (
                <button
                  key={o.plan}
                  type="button"
                  onClick={() => setMemberTier(o.plan)}
                  className={cn('px-2.5 py-1 rounded-lg text-xs font-semibold border transition', memberTier === o.plan ? 'bg-blue-600 text-white border-blue-600' : 'bg-card text-foreground border-border hover:bg-muted')}
                >
                  {tierLabel(o)} · {money(price)}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {accPrice != null && a?.source !== 'demo' && (
        <button
          type="button"
          role="checkbox"
          aria-checked={accounting}
          data-testid="co-accounting"
          onClick={() => setAccounting(!accounting)}
          className={cn(tile(accounting), 'w-full text-left flex items-start gap-2 hover:bg-muted/40')}
        >
          <span
            className={cn(
              'mt-0.5 h-4 w-4 shrink-0 rounded border flex items-center justify-center',
              accounting ? 'bg-blue-600 border-blue-600 text-white' : 'border-border',
            )}
          >
            {accounting && <Check size={12} />}
          </span>
          <BookOpen size={16} className={cn('mt-0.5 shrink-0', accounting ? 'text-blue-600' : 'text-muted-foreground')} />
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold text-foreground">{t('accAddonTitle')}</span>
            <span className="block text-xs text-muted-foreground">
              {t('coAccountingSub')}
              {acc.data?.source === 'grandfather' && acc.data.active_until
                ? ` · ${t('accAddonStatusFree', { date: formatDate(acc.data.active_until) })}`
                : ''}
            </span>
          </span>
          <span className={cn('text-sm font-semibold whitespace-nowrap', accounting ? 'text-blue-700 dark:text-blue-300' : 'text-muted-foreground')}>
            {accounting ? `+${money(accPrice)}` : period(accPrice)}
          </span>
        </button>
      )}
    </div>
  )
}
