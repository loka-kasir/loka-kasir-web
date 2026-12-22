import type React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BookCheck as BookOpenCheck, Check, Gift } from '@/components/icons/loka'
import { useAccountingAddon } from '@/hooks/useAccountingAddon'
import { useSubscriptionPrices } from '@/hooks/useSubscriptionPrices'
import { ACCOUNTING_ADDON_PLAN } from '@/api/accountingAddon'
import { t } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import Header from '@/components/layout/Header'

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
    // Halaman setinggi penuh (h-full): pita harus berbagi tinggi dengannya,
    // bukan menambah — kalau tidak, bagian bawah halaman terpotong.
    return (
      <div className="flex h-full min-h-0 min-w-0 flex-col">
        {data?.lapsed && !data.active && <LapsedBanner />}
        {data?.active && data.source === 'grandfather' && data.active_until && (
          <GrandfatherBanner until={data.active_until} />
        )}
        <div className="min-h-0 min-w-0 flex-1">{children}</div>
      </div>
    )
  }
  return <AccountingAddonOffer />
}

// Kartu penawaran menggantikan halamannya, jadi judul halamannya dibawa ke sini.
const PAGE_TITLE = {
  accounts: 'navAccAccounts',
  mappings: 'navAccMappings',
  journal: 'navAccJournal',
  ledger: 'navAccLedger',
  'trial-balance': 'navAccTrialBalance',
  'profit-loss': 'navAccProfitLoss',
  'balance-sheet': 'navAccBalanceSheet',
} as const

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
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-primary/20 bg-primary-subtle px-4 py-2 text-sm lg:px-6">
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
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-warning/20 bg-warning-subtle px-4 py-2 text-sm lg:px-6">
      <span className="text-foreground">{t('accAddonLapsed')}</span>
      <Link to="/membership#accounting-addon" className="font-medium text-primary hover:underline">{t('accAddonRenew')}</Link>
    </div>
  )
}

function AccountingAddonOffer() {
  const prices = useSubscriptionPrices()
  const monthly = prices.displayOf(ACCOUNTING_ADDON_PLAN)
  const page = useLocation().pathname.split('/').pop() ?? ''
  const title = page in PAGE_TITLE ? PAGE_TITLE[page as keyof typeof PAGE_TITLE] : 'accAddonTitle'
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <Header title={t(title)} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        <section className="mx-auto max-w-xl rounded-2xl border border-border bg-card p-6 sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-subtle text-primary">
            <BookOpenCheck size={22} />
          </div>
          <h2 className="mt-5 text-lg font-semibold text-foreground">{t('accAddonTitle')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('accAddonPitch')}</p>
          <ul className="mt-6 space-y-3 text-sm leading-relaxed text-foreground">
            {(['accAddonPoint1', 'accAddonPoint2', 'accAddonPoint3'] as const).map((k) => (
              <li key={k} className="flex gap-3"><Check size={16} strokeWidth={2.5} className="mt-[3px] shrink-0 text-primary" aria-hidden />{t(k)}</li>
            ))}
          </ul>
          <div className="mt-8 space-y-4 border-t border-border pt-6">
            {monthly && <p className="text-sm font-medium text-foreground">{t('accAddonPrice', { price: monthly })}</p>}
            <Button asChild className="w-full sm:w-auto">
              <Link to="/membership#accounting-addon">{t('accAddonBuy')}</Link>
            </Button>
          </div>
        </section>
      </div>
    </div>
  )
}
