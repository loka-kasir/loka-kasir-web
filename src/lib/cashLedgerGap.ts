import type { AccAccount, AccMapping } from '@/api/accounting'
import type { CashAccount } from '@/api/cashAccounts'

export interface CashLedgerGap {
  /** Perkiraan kembaran akun kas ini di pembukuan. */
  accountId: string
  ledgerBalance: number
  /** Saldo Neraca dikurangi saldo Kas & Rekening. */
  difference: number
  /** Nama peran yang dipetakan ke akun ini (mis. "Kas laci kasir"). */
  roles: string[]
}

/**
 * Selisih saldo Kas & Rekening dengan Neraca per akun kas.
 *
 * Kas & Rekening hanya memuat uang yang dicatat di akunnya. Neraca juga memuat
 * uang dari peran yang DIPETAKAN ke akun itu — isi saldo member dan penjualan
 * tunai bila "Kas laci kasir" diarahkan ke Kas Kecil. Akun tanpa selisih tidak
 * ada di hasilnya.
 */
export function cashLedgerGaps(cashAccounts: CashAccount[], accounts: AccAccount[], mappings: AccMapping[]): Map<string, CashLedgerGap> {
  const gaps = new Map<string, CashLedgerGap>()
  for (const cash of cashAccounts) {
    const twin = accounts.find(account => account.cash_account_id === cash.id)
    if (!twin || twin.balance == null || cash.balance == null) continue
    const difference = Math.round((twin.balance - cash.balance) * 100) / 100
    if (difference === 0) continue
    gaps.set(cash.id, {
      accountId: twin.id,
      ledgerBalance: twin.balance,
      difference,
      roles: mappings.filter(mapping => mapping.account_id === twin.id).map(mapping => mapping.label),
    })
  }
  return gaps
}
