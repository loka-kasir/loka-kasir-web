import { describe, expect, it } from 'vitest'
import type { AccAccount, AccMapping } from '@/api/accounting'
import type { CashAccount } from '@/api/cashAccounts'
import { cashLedgerGaps } from './cashLedgerGap'

const cash = (id: string, balance: number | null) => ({ id, balance }) as CashAccount
const twin = (id: string, cashId: string, balance: number | null) => ({ id, cash_account_id: cashId, balance }) as AccAccount
const role = (label: string, accountId: string) => ({ role: label, label, account_id: accountId }) as AccMapping

describe('selisih Kas & Rekening dengan Neraca', () => {
  it('laci dipetakan ke Kas Kecil: isi saldo 101.000 hanya ada di Neraca', () => {
    const gaps = cashLedgerGaps([cash('fo', 171999)], [twin('acc', 'fo', 272999)], [role('Kas laci kasir', 'acc'), role('Penjualan', 'lain')])
    expect(gaps.get('fo')).toEqual({ accountId: 'acc', ledgerBalance: 272999, difference: 101000, roles: ['Kas laci kasir'] })
  })
  it('saldo sama, pecahan biner, dan saldo yang tidak terlihat bukan selisih', () => {
    const gaps = cashLedgerGaps(
      [cash('a', 0.3), cash('b', null), cash('c', 5), cash('d', 5)],
      [twin('1', 'a', 0.1 + 0.2), twin('2', 'b', 9), twin('3', 'c', null)], [])
    expect(gaps.size).toBe(0)
  })
})
