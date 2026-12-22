import { Link } from 'react-router-dom'
import { AlertTriangle as TriangleAlert } from '@/components/icons/loka'
import type { CashLedgerGap } from '@/lib/cashLedgerGap'
import { formatCurrency } from '@/lib/utils'
import { t } from '@/lib/i18n'

/** Menjelaskan kenapa saldo akun ini berbeda dengan Neraca, dan ke mana harus melihat. */
export default function CashLedgerGapNotice({ gap }: { gap: CashLedgerGap }) {
  return (
    <div role="note" className="flex gap-3 rounded-xl border border-warning/20 bg-warning-subtle px-4 py-3">
      <TriangleAlert size={16} className="mt-0.5 shrink-0 text-warning" />
      <div className="min-w-0 space-y-1.5 text-xs leading-relaxed text-foreground">
        <p className="text-sm font-semibold">
          {t('cashGapTitle', { ledger: formatCurrency(gap.ledgerBalance), diff: formatCurrency(Math.abs(gap.difference)) })}
        </p>
        <p>{gap.roles.length ? t('cashGapMapped', { roles: gap.roles.join(', ') }) : t('cashGapUnknown')}</p>
        {gap.roles.length > 0 && <p>{t('cashGapDeposit')}</p>}
        <p className="flex flex-wrap gap-x-4 gap-y-1 font-semibold">
          <Link to={`/accounting/ledger?account_id=${gap.accountId}`} className="text-primary hover:underline">{t('cashGapOpenLedger')}</Link>
          <Link to="/accounting/mappings" className="text-primary hover:underline">{t('navAccMappings')}</Link>
        </p>
      </div>
    </div>
  )
}
