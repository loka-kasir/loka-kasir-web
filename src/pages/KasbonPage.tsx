import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Header from '@/components/layout/Header'
import EmptyState from '@/components/ui/EmptyState'
import { DataTable } from '@/components/ui/Table'
import Pagination from '@/components/ui/Pagination'
import Badge from '@/components/ui/Badge'
import TransactionDetailModal from '@/components/transactions/TransactionDetailModal'
import TransactionDeleteModal from '@/components/transactions/TransactionDeleteModal'
import { getKasbonList } from '@/api/kasbon'
import KasbonRecapPanel from '@/components/customers/KasbonRecapPanel'
import { useOutletStore } from '@/store/outletStore'
import type { Transaction } from '@/types'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { t } from '@/lib/i18n'

export default function KasbonPage() {
  const { selected: selectedOutlet } = useOutletStore()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null)

  const outletId = selectedOutlet?.id
  const [view, setView] = useState<'bills' | 'customers'>('bills')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['kasbon', { page, limit: 20, search, outlet_id: outletId }],
    queryFn: () => getKasbonList({
      page,
      limit: 20,
      search: search || undefined,
      outlet_id: outletId || undefined,
    }),
  })

  const transactions = data?.data?.data?.results ?? []
  const total = data?.data?.data?.total ?? 0

  const columns = [
    {
      key: 'bill_number',
      label: t('kasbonBillNumber'),
      render: (row: Transaction) => (
        <span className="font-mono text-sm font-semibold text-foreground">#{row.bill_number}</span>
      ),
    },
    {
      key: 'customer',
      label: t('navCustomers'),
      render: (row: Transaction) => (
        <span className="text-sm text-muted-foreground">{row.customer?.name || t('kasbonWalkIn')}</span>
      ),
    },
    {
      key: 'final_price',
      label: t('kasbonTotalBill'),
      render: (row: Transaction) => (
        <span className="font-semibold text-foreground">{formatCurrency(row.final_price)}</span>
      ),
    },
    {
      key: 'amount_received',
      label: t('kasbonPaid'),
      render: (row: Transaction) => (
        <span className="text-sm text-green-700 dark:text-green-400">{formatCurrency(row.amount_received ?? 0)}</span>
      ),
    },
    {
      key: 'remaining',
      label: t('kasbonRemaining'),
      render: (row: Transaction) => {
        const remaining = row.final_price - (row.amount_received ?? 0)
        return (
          <span className="font-semibold text-orange-700 dark:text-orange-400">{formatCurrency(remaining > 0 ? remaining : 0)}</span>
        )
      },
    },
    {
      key: 'status',
      label: t('labelStatus'),
      render: () => <Badge variant="yellow">{t('kasbonLabel')}</Badge>,
    },
    {
      key: 'created_at',
      label: t('labelTime'),
      render: (row: Transaction) => (
        <span className="text-xs text-muted-foreground">{formatDateTime(row.created_at)}</span>
      ),
    },
  ]

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('navCredit')} subtitle={t('kasbonPageSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        <div className="mb-4 flex gap-2">
          {(['bills', 'customers'] as const).map(v => (
            <button key={v} type="button" onClick={() => setView(v)} data-kasbon-view={v}
              className={`px-3 py-1.5 text-sm rounded-full border ${view === v ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
              {v === 'bills' ? t('kasbonTabBills') : t('kasbonRecapTitle')}
            </button>
          ))}
        </div>
        {view === 'customers' ? (
          <div className="bg-card rounded-2xl border border-border"><KasbonRecapPanel outletId={outletId || undefined} /></div>
        ) : (
        <div className="bg-card rounded-2xl border border-border">
          {/* Search bar */}
          <div className="p-4 border-b border-border flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              placeholder={t('kasbonSearch')}
              className="flex-1 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <span className="text-sm text-muted-foreground">{t('kasbonUnpaidCount', { count: total })}</span>
          </div>

          <DataTable serverPaginated
            columns={columns as never[]}
            data={transactions as never[]}
            loading={isLoading} error={error} onRetry={refetch}
            onRowClick={(row) => setSelectedId((row as Transaction).transaction_id)}
            emptySlot={
              <EmptyState
                title={t('kasbonEmpty')}
                description={t('kasbonEmptyDesc')}
              />
            }
          />
          <Pagination page={page} total={total} limit={20} onChange={setPage} />
        </div>
        )}
      </div>

      {selectedId && !deleteTarget && (
        <TransactionDetailModal
          transactionId={selectedId}
          onClose={() => setSelectedId(null)}
          onRefund={() => {}}
          onCancel={() => {}}
          onDelete={(id) => setDeleteTarget(transactions.find((tx) => tx.transaction_id === id) ?? null)}
        />
      )}

      {deleteTarget && (
        <TransactionDeleteModal
          transactionId={deleteTarget.transaction_id}
          billNumber={deleteTarget.bill_number}
          onClose={() => setDeleteTarget(null)}
          onSuccess={() => { setDeleteTarget(null); setSelectedId(null) }}
        />
      )}
    </div>
  )
}
