import { Search, CalendarRange, Store as GitBranch, X } from '@/components/icons/loka'
import SearchableSelect from '@/components/ui/SearchableSelect'
import type { Transaction } from '@/types'
import { formatDateTime } from '@/lib/utils'
// Diimpor sebagai `msg` karena berkas ini memakai `t` sebagai nama variabel
// transaksi di beberapa closure — nama yang sudah ada lebih dulu.
import { t as msg } from '@/lib/i18n'
import ExportMenu from '@/components/ui/ExportMenu'

interface TransactionFiltersProps {
  search: string
  setSearch: (v: string) => void
  statusFilter: string
  setStatusFilter: (v: string) => void
  /** Kode metode bayar (CASH/QRIS/TRANSFER); kosong = semua. */
  methodFilter: string
  setMethodFilter: (v: string) => void
  startDate: string
  setStartDate: (v: string) => void
  endDate: string
  setEndDate: (v: string) => void
  setPage: (page: number) => void
  selectedOutletName?: string
  total: number
  transactions: Transaction[]
}

export default function TransactionFilters({
  search,
  setSearch,
  statusFilter,
  setStatusFilter,
  methodFilter,
  setMethodFilter,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  setPage,
  selectedOutletName,
  total,
  transactions,
}: TransactionFiltersProps) {
  const hasDateFilter = !!startDate || !!endDate

  const handleExport = () => {
    const rows = transactions.map(t => ({
      // Judul kolom memakai kunci terhitung: berkas ekspor ikut bahasa
      // dasbor, karena yang membukanya adalah orang yang sama.
      [msg('txReceiptNumber')]: t.bill_number,
      [msg('labelOutlet')]: t.outlet?.name ?? '-',
      [msg('navCustomers')]: t.customer?.name || msg('txWalkInCustomer'),
      [msg('labelCashier')]: t.cashier?.name || '-',
      [msg('txOrderType')]: t.order_type?.name || '-',
      [msg('labelTotal')]: t.final_price,
      [msg('labelDiscount')]: t.discount,
      [msg('labelTax')]: t.tax,
      [msg('labelStatus')]: t.is_canceled
        ? msg('statusCancelled')
        : t.is_refunded
          ? msg('txStatusRefunded')
          : t.payment_status === 'paid'
            ? msg('statusPaid')
            : t.payment_status === 'partial_paid'
              ? msg('statusPartial')
              : msg('txStatusAwaitingPayment'),
      [msg('labelTime')]: formatDateTime(t.created_at),
    }))
    return rows
  }

  return (
    <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
      {/* Search */}
      <div className="relative flex-1 min-w-56 max-w-xs">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          placeholder={msg('txSearchReceipt')}
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Status filter */}
      <SearchableSelect
        value={statusFilter}
        onChange={(v) => { setStatusFilter(v); setPage(1) }}
        options={[
          { value: '', label: msg('labelAllStatus') },
          { value: 'paid', label: msg('statusPaid') },
          { value: 'pending', label: msg('txStatusAwaitingPayment') },
          { value: 'canceled', label: msg('statusCancelled') },
          { value: 'refunded', label: msg('txStatusRefunded') },
        ]}
        clearable={false}
        size="sm"
        label={msg('labelStatus')}
        className="w-auto min-w-44"
      />

      {/* Metode bayar — nota yang dibayar campuran ikut di tiap metodenya. */}
      <SearchableSelect
        value={methodFilter}
        onChange={(v) => { setMethodFilter(v); setPage(1) }}
        options={[
          { value: '', label: msg('payMethodAll') },
          { value: 'CASH', label: msg('payMethodCash') },
          { value: 'QRIS', label: 'QRIS' },
          { value: 'TRANSFER', label: msg('payMethodTransfer') },
          { value: 'QRIS,TRANSFER', label: msg('payMethodNonCash') },
        ]}
        clearable={false}
        size="sm"
        label={msg('payMethodFilter')}
        className="w-auto min-w-44"
      />

      {/* Date range filter */}
      <div className="flex w-full items-center gap-1.5 sm:w-auto">
        <CalendarRange size={14} className="hidden shrink-0 text-muted-foreground sm:block" />
        <input
          type="date"
          aria-label={msg('cashDiscFrom')}
          value={startDate}
          onChange={(e) => { setStartDate(e.target.value); setPage(1) }}
          className="min-w-0 flex-1 py-2 px-2 text-sm border sm:flex-none border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-muted-foreground"
        />
        <span className="text-muted-foreground text-xs">—</span>
        <input
          type="date"
          aria-label={msg('cashDiscTo')}
          value={endDate}
          onChange={(e) => { setEndDate(e.target.value); setPage(1) }}
          className="min-w-0 flex-1 py-2 px-2 text-sm border sm:flex-none border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-muted-foreground"
        />
        {hasDateFilter && (
          <button
            onClick={() => { setStartDate(''); setEndDate(''); setPage(1) }}
            className="p-1 text-muted-foreground hover:text-red-500 dark:hover:text-red-400 transition"
            title={msg('txClearDateFilter')}
            aria-label={msg('txClearDateFilter')}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Outlet indicator */}
      {selectedOutletName && (
        <div className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 px-3 py-2 rounded-xl font-medium">
          <GitBranch size={12} />
          {selectedOutletName}
        </div>
      )}

      <p className="text-sm text-muted-foreground ml-auto shrink-0">
        {msg('totalColon')} <span className="font-semibold text-foreground">{total}</span>
      </p>
      {/* Label disembunyikan di layar sedang supaya tombol ini tidak turun
          sendirian ke baris kedua bilah filter. */}
      <ExportMenu rows={handleExport} filename="transaksi" title={msg('navTransactions')} disabled={!transactions.length} />
    </div>
  )
}
