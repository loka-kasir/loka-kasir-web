import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { DataTable } from '@/components/ui/Table'
import EmptyState from '@/components/ui/EmptyState'
import ReportDateRange from '@/components/reports/ReportDateRange'
import KasbonLedgerModal from '@/components/customers/KasbonLedgerModal'
import { getKasbonByCustomer, type KasbonCustomerTotal } from '@/api/kasbon'
import { monthStartISO } from '@/lib/reportRange'
import { formatCurrency, formatDate, todayISODate } from '@/lib/utils'
import { t } from '@/lib/i18n'

const nameOf = (r: KasbonCustomerTotal) => (r.customer_id ? r.name : t('kasbonRecapNoCustomer'))

/**
 * Rekap Kasbon — total bon tiap pelanggan pada satu periode (bawaan: tanggal 1
 * sampai hari ini), untuk menagih per orang: "Bu Ima, bon bulan ini sekian".
 * Klik pelanggan membuka buku bonnya.
 */
export default function KasbonRecapPanel({ outletId }: { outletId?: string }) {
  const [range, setRange] = useState({ from: monthStartISO(), to: todayISODate() })
  const [ledgerOf, setLedgerOf] = useState<KasbonCustomerTotal | null>(null)
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['kasbon-recap', range, outletId],
    queryFn: () => getKasbonByCustomer({ start_date: range.from, end_date: range.to, outlet_id: outletId }),
    select: r => r.data.data,
  })
  const rows = data?.customers ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 p-4 border-b border-border">
        <ReportDateRange from={range.from} to={range.to} maxDate={todayISODate()} onChange={setRange} />
        {data && (
          <div className="text-right">
            <p className="text-xs text-muted-foreground">{t('kasbonRecapTotal')}</p>
            <p className="text-lg font-semibold text-orange-700 dark:text-orange-400" data-kasbon-recap-total>{formatCurrency(data.outstanding_total)}</p>
            <p className="text-xs text-muted-foreground">{t('kasbonRecapCustomers', { count: rows.length })} · {t('kasbonRecapBills', { count: data.outstanding_count })}</p>
          </div>
        )}
      </div>
      <div className="px-4 pb-4">
        <DataTable<KasbonCustomerTotal>
          data={rows} loading={isLoading} error={error} onRetry={() => void refetch()}
          searchText={r => `${nameOf(r)} ${r.phone ?? ''}`}
          emptySlot={<EmptyState title={t('kasbonRecapEmpty')} description={t('kasbonRecapEmptyHint')} />}
          onRowClick={r => { if (r.customer_id) setLedgerOf(r) }}
          exportOptions={{
            filename: `rekap-kasbon-${range.from}-${range.to}`, title: t('kasbonRecapTitle'),
            subtitle: `${formatDate(range.from)} – ${formatDate(range.to)}`,
            rows: view => view.map(r => ({
              [t('navCustomers')]: nameOf(r),
              [t('kasbonRecapPhone')]: r.phone ?? '',
              [t('kasbonBillNumber')]: r.count,
              [t('kasbonRecapBillTotal')]: r.bill_total,
              [t('kasbonRecapPaid')]: r.paid_total,
              [t('kasbonRecapRemaining')]: r.outstanding,
              [t('kasbonRecapDue')]: r.due_amount,
              [t('kasbonRecapLastBill')]: formatDate(r.last_at),
            })),
          }}
          columns={[
            { key: 'name', label: t('navCustomers'), sortValue: nameOf, render: r => (
              <div><p className="font-medium">{nameOf(r)}</p>{r.phone && <p className="text-xs text-muted-foreground">{r.phone}</p>}</div>
            ) },
            { key: 'count', label: t('kasbonBillNumber'), render: r => t('kasbonRecapBills', { count: r.count }) },
            { key: 'bill_total', label: t('kasbonRecapBillTotal'), render: r => formatCurrency(r.bill_total) },
            { key: 'paid_total', label: t('kasbonRecapPaid'), render: r => <span className="text-green-700 dark:text-green-400">{formatCurrency(r.paid_total)}</span> },
            { key: 'outstanding', label: t('kasbonRecapRemaining'), render: r => (
              <div>
                <p className="font-semibold text-orange-700 dark:text-orange-400">{formatCurrency(r.outstanding)}</p>
                {r.due_amount > 0 && <p className="text-xs text-destructive">{t('kasbonRecapDue')}: {formatCurrency(r.due_amount)}</p>}
              </div>
            ) },
            { key: 'last_at', label: t('kasbonRecapLastBill'), render: r => <span className="text-xs text-muted-foreground">{formatDate(r.last_at)}</span> },
          ]}
        />
      </div>
      {ledgerOf?.customer_id && (
        <KasbonLedgerModal customerId={ledgerOf.customer_id} name={nameOf(ledgerOf)} oldestAt={ledgerOf.first_at}
          outletId={outletId} onClose={() => setLedgerOf(null)} />
      )}
    </div>
  )
}
