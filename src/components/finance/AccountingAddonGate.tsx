import type React from 'react'
import { Link } from 'react-router-dom'
import { BookOpenCheck, Gift } from 'lucide-react'
import { useAccountingAddon } from '@/hooks/useAccountingAddon'
import { useSubscriptionPrices } from '@/hooks/useSubscriptionPrices'
import { ACCOUNTING_ADDON_PLAN } from '@/api/accountingAddon'
import { t } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'

/**
 * Gerbang halaman modul akuntansi (add-on terpisah dari Pro).
 *
 * - Aktif (trial, dibayar, atau masa gratis pengguna lama) → halaman tampil;
 *   masa gratis diberi pita "gratis sampai …".
 * - Pernah aktif lalu berakhir → halaman tetap tampil (server melayani
 *   GET), tulisan ditolak server.
 * - Belum pernah punya → kartu penawaran.
 * - Keadaan belum/tidak terbaca → halaman tampil; server tetap penjaganya.
 */
export default function AccountingAddonGate({ children }: { children: React.ReactNode }) {
  const { data } = useAccountingAddon()
  if (!data || data.active || data.lapsed) {
    return (
      <>
        {data?.lapsed && !data.active && <LapsedBanner />}
        {data?.active && data.source === 'grandfather' && data.active_until && (
          <GrandfatherBanner until={data.active_until} />
        )}
        {children}
      </>
    )
  }
  return <AccountingAddonOffer />
}

/**
 * Batas dari server eksklusif: masa yang berakhir tepat tengah malam (mis.
 * 1 April 00.00 WIB) tampil sebagai hari terakhirnya (31 Mar). Batas pengguna
 * lama = ujung paket Pro yang sedang berjalan.
 */
function lastActiveMoment(until: string): string {
  const ms = Date.parse(until)
  return Number.isNaN(ms) ? until : new Date(ms - 1).toISOString()
}

function GrandfatherBanner({ until }: { until: string }) {
  const prices = useSubscriptionPrices()
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-primary/30 bg-primary-subtle px-4 py-3 text-sm">
      <Gift size={16} className="shrink-0 text-primary" />
      <span className="text-foreground">
        {t('accAddonFreeUntil', { date: formatDate(lastActiveMoment(until)), price: prices.displayOf(ACCOUNTING_ADDON_PLAN) })}
      </span>
      <Link to="/membership#accounting-addon" className="font-medium text-primary hover:underline">{t('accAddonSeePlan')}</Link>
    </div>
  )
}

function LapsedBanner() {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
      <span className="text-foreground">{t('accAddonLapsed')}</span>
      <Link to="/membership#accounting-addon" className="font-medium text-primary hover:underline">{t('accAddonRenew')}</Link>
    </div>
  )
}

export function AccountingAddonOffer() {
  const prices = useSubscriptionPrices()
  const monthly = prices.displayOf(ACCOUNTING_ADDON_PLAN)
  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-border bg-card p-6 text-center space-y-4">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-subtle text-primary">
        <BookOpenCheck size={22} />
      </div>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-foreground">{t('accAddonTitle')}</h2>
        <p className="text-sm text-muted-foreground">{t('accAddonPitch')}</p>
      </div>
      <ul className="mx-auto max-w-sm space-y-1 text-left text-sm text-foreground">
        {(['accAddonPoint1', 'accAddonPoint2', 'accAddonPoint3'] as const).map((k) => (
          <li key={k} className="flex gap-2"><span className="text-primary">✓</span>{t(k)}</li>
        ))}
      </ul>
      {monthly && <p className="text-sm font-medium text-foreground">{t('accAddonPrice', { price: monthly })}</p>}
      <Button asChild>
        <Link to="/membership#accounting-addon">{t('accAddonBuy')}</Link>
      </Button>
    </div>
  )
}
