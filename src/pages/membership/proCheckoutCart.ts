import { t } from '@/lib/i18n'

/** Tambahan yang dipilih di checkout Pro — ikut SATU tagihan (`bundle`). */
export interface ProCheckoutCart {
  accounting: boolean
  accountingPrice: number
  memberTier: string | null
  memberLabel: string
  memberPrice: number
  outletIds: string[]
  newOutletNames: string[]
  outletPrice: number
}

export const EMPTY_CART: ProCheckoutCart = {
  accounting: false,
  accountingPrice: 0,
  memberTier: null,
  memberLabel: '',
  memberPrice: 0,
  outletIds: [],
  newOutletNames: [],
  outletPrice: 0,
}

export const cartOutletCount = (c: ProCheckoutCart) => c.outletIds.length + c.newOutletNames.length

export const cartLines = (c: ProCheckoutCart) => {
  const lines: { label: string; amount: number }[] = []
  const outlets = cartOutletCount(c)
  if (outlets > 0 && c.outletPrice > 0) lines.push({ label: t('coLineOutlets', { count: outlets }), amount: outlets * c.outletPrice })
  if (c.memberTier && c.memberPrice > 0) lines.push({ label: t('coLineMembers', { label: c.memberLabel }), amount: c.memberPrice })
  if (c.accounting && c.accountingPrice > 0) lines.push({ label: t('accAddonTitle'), amount: c.accountingPrice })
  return lines
}

export const cartTotal = (c: ProCheckoutCart) => cartLines(c).reduce((sum, l) => sum + l.amount, 0)

/** Isi `bundle` untuk server; [createdOutletIds] = id outlet baru. */
export function cartBundle(c: ProCheckoutCart, createdOutletIds: string[]) {
  const ids = [...c.outletIds, ...createdOutletIds]
  if (!c.accounting && !c.memberTier && ids.length === 0) return undefined
  return {
    ...(c.accounting ? { accounting: true } : {}),
    ...(c.memberTier ? { member_tier: c.memberTier } : {}),
    ...(ids.length > 0 ? { outlet_ids: ids } : {}),
  }
}
