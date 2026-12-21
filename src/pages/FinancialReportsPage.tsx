import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { DollarSign, TrendingUp, ArrowDownCircle, ArrowUpCircle, CalendarRange, X, BookOpen } from 'lucide-react'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import Badge from '@/components/ui/Badge'
import StatCard from '@/components/ui/StatCard'
import NonCashPaymentReport from '@/components/reports/NonCashPaymentReport'
import { getShifts } from '@/api/shifts'
import { useOutletStore } from '@/store/outletStore'
import { formatCurrency, formatDateTime, todayISODate } from '@/lib/utils'
import type { Shift } from '@/types'
import { t } from '@/lib/i18n'
import ExportMenu from '@/components/ui/ExportMenu'

export default function FinancialReportsPage() {
  const { selected: selectedOutlet } = useOutletStore()
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const hasDateFilter = !!startDate || !!endDate

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['shifts-financial', selectedOutlet?.id, startDate, endDate],
    queryFn: () => getShifts({
      limit: 100,
      outlet_id: selectedOutlet?.id,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
    }),
  })

  const shifts: Shift[] = data?.data?.data?.results ?? []

  // ── Aggregate financial summary ──
  const totalSales     = shifts.reduce((s, sh) => s + (sh.total_sales ?? 0), 0)
  const totalRefunds   = shifts.reduce((s, sh) => s + (sh.total_refunds ?? 0), 0)
  const totalOpenCash  = shifts.reduce((s, sh) => s + (sh.opening_cash ?? 0), 0)
  const totalTax       = shifts.reduce((s, sh) => s + (sh.total_tax ?? 0), 0)
  // Kas masuk/keluar di luar penjualan (setoran modal, ambil uang, beli gas/galon).
  const totalCashIn    = shifts.reduce((s, sh) => s + (sh.total_cash_in ?? 0), 0)
  const totalCashOut   = shifts.reduce((s, sh) => s + (sh.total_cash_out ?? 0), 0)
  const netRevenue     = totalSales - totalRefunds

  const openShifts   = shifts.filter((s) => s.status === 'open').length
  const closedShifts = shifts.filter((s) => s.status === 'closed').length

  const handleExportJurnal = () => {
    const rows: Record<string, string | number>[] = []
    shifts.forEach((s) => {
      // Tanggal lokal, bukan potongan string UTC — shift yang dibuka sebelum 07.00 WIB
      // tidak boleh terbukukan di hari sebelumnya.
      const tanggal = s.opened_at ? todayISODate(new Date(s.opened_at)) : ''
      const keterangan = t('financeSalesShift', { id: s.id.slice(0, 8) })
      // Debit — Kas & Bank
      rows.push({
        [t('labelDate')]: tanggal,
        [t('finAccountCode')]: '1-1001',
        [t('finAccountName')]: t('finCashAndBank'),
        [t('finDebit')]: s.total_sales ?? 0,
        [t('finCredit')]: 0,
        [t('finDescription')]: keterangan,
      })
      // Kredit — Pendapatan Penjualan
      rows.push({
        [t('labelDate')]: tanggal,
        [t('finAccountCode')]: '4-1001',
        [t('finAccountName')]: t('finSalesRevenue'),
        [t('finDebit')]: 0,
        [t('finCredit')]: s.total_sales ?? 0,
        [t('finDescription')]: keterangan,
      })
      // Refund reversal (jika ada)
      if ((s.total_refunds ?? 0) > 0) {
        const keteranganRefund = t('financeRefundShift', { id: s.id.slice(0, 8) })
        rows.push({
          [t('labelDate')]: tanggal,
          [t('finAccountCode')]: '4-1001',
          [t('finAccountName')]: t('finSalesRevenue'),
          [t('finDebit')]: s.total_refunds ?? 0,
          [t('finCredit')]: 0,
          [t('finDescription')]: keteranganRefund,
        })
        rows.push({
          [t('labelDate')]: tanggal,
          [t('finAccountCode')]: '1-1001',
          [t('finAccountName')]: t('finCashAndBank'),
          [t('finDebit')]: 0,
          [t('finCredit')]: s.total_refunds ?? 0,
          [t('finDescription')]: keteranganRefund,
        })
      }
      // Kas masuk non-penjualan (setoran modal, pendapatan lain).
      if ((s.total_cash_in ?? 0) > 0) {
        const ket = t('financeCashInShift', { id: s.id.slice(0, 8) })
        rows.push({ [t('labelDate')]: tanggal, [t('finAccountCode')]: '1-1001', [t('finAccountName')]: t('finCashAndBank'),            [t('finDebit')]: s.total_cash_in!, [t('finCredit')]: 0,                [t('finDescription')]: ket })
        rows.push({ [t('labelDate')]: tanggal, [t('finAccountCode')]: '4-2001', [t('finAccountName')]: t('finOtherIncome'),  [t('finDebit')]: 0,                [t('finCredit')]: s.total_cash_in!, [t('finDescription')]: ket })
      }
      // Kas keluar shift = pengeluaran operasional yang dibayar dari laci kasir.
      if ((s.total_cash_out ?? 0) > 0) {
        const ket = t('financeCashOutShift', { id: s.id.slice(0, 8) })
        rows.push({ [t('labelDate')]: tanggal, [t('finAccountCode')]: '6-1001', [t('finAccountName')]: t('finOperatingExpense'), [t('finDebit')]: s.total_cash_out!, [t('finCredit')]: 0,                 [t('finDescription')]: ket })
        rows.push({ [t('labelDate')]: tanggal, [t('finAccountCode')]: '1-1001', [t('finAccountName')]: t('finCashAndBank'),        [t('finDebit')]: 0,                 [t('finCredit')]: s.total_cash_out!, [t('finDescription')]: ket })
      }
    })
    return rows
  }

  const handleExport = () => {
    // Judul kolom mengikuti bahasa dasbor. Satuan mata uang sengaja tidak
    // ditulis di judul: outlet yang membukukan yen atau ringgit akan melihat
    // "(Rp)" yang salah di setiap kolom angkanya.
    const rows = shifts.map((s) => ({
      [t('labelCashier')]: s.cashier?.name ?? '-',
      [t('labelDevice')]: s.terminal?.name ?? '-',
      [t('labelOutlet')]: s.outlet?.name ?? '-',
      [t('finOpenedAt')]: formatDateTime(s.opened_at),
      [t('finClosedAt')]: s.closed_at ? formatDateTime(s.closed_at) : '-',
      [t('shiftOpeningCash')]: s.opening_cash ?? 0,
      [t('finClosingCash')]: s.closing_cash ?? 0,
      [t('shiftTotalSales')]: s.total_sales ?? 0,
      [t('finRefunds')]: s.total_refunds ?? 0,
      // Kas masuk/keluar di luar penjualan (setoran modal, ambil uang, beli
      // galon/gas, dsb.) — dicatat kasir lewat fitur kas masuk/kas keluar shift.
      [t('finOtherCashIn')]: s.total_cash_in ?? 0,
      [t('finCashOut')]: s.total_cash_out ?? 0,
      [t('finTax')]: s.total_tax ?? 0,
      [t('finNet')]: (s.total_sales ?? 0) - (s.total_refunds ?? 0),
      [t('shiftCashDiff')]: s.discrepancy ?? 0,
      [t('labelStatus')]: s.status === 'open' ? t('shiftOpen') : t('shiftClosed'),
    }))
    return rows
  }

  const columns = [
    {
      key: 'cashier',
      label: t('finCashierDevice'),
      render: (row: Shift) => (
        <div>
          <p className="text-sm font-medium text-foreground">{row.cashier?.name ?? '-'}</p>
          <p className="text-xs text-muted-foreground">{row.terminal?.name ?? '-'} · {row.outlet?.name ?? '-'}</p>
        </div>
      ),
    },
    {
      key: 'opened_at',
      label: t('labelPeriod'),
      render: (row: Shift) => (
        <div>
          <p className="text-xs text-foreground">{formatDateTime(row.opened_at)}</p>
          <p className="text-xs text-muted-foreground">{row.closed_at ? formatDateTime(row.closed_at) : t('finNotClosed')}</p>
        </div>
      ),
    },
    {
      key: 'opening_cash',
      label: t('shiftOpeningCash'),
      render: (row: Shift) => (
        <span className="text-sm text-foreground">{formatCurrency(row.opening_cash ?? 0)}</span>
      ),
    },
    {
      key: 'closing_cash',
      label: t('finClosingCash'),
      render: (row: Shift) => (
        <span className="text-sm text-foreground">
          {row.closing_cash != null ? formatCurrency(row.closing_cash) : <span className="text-muted-foreground">—</span>}
        </span>
      ),
    },
    {
      key: 'total_sales',
      label: t('shiftTotalSales'),
      render: (row: Shift) => (
        <span className="text-sm font-semibold text-foreground">{formatCurrency(row.total_sales ?? 0)}</span>
      ),
    },
    {
      key: 'total_refunds',
      label: t('finRefunds'),
      render: (row: Shift) => (
        <span className={`text-sm ${(row.total_refunds ?? 0) > 0 ? 'text-red-500 dark:text-red-400 font-medium' : 'text-muted-foreground'}`}>
          {(row.total_refunds ?? 0) > 0 ? `- ${formatCurrency(row.total_refunds!)}` : '—'}
        </span>
      ),
    },
    {
      key: 'total_tax',
      label: t('finTax'),
      render: (row: Shift) => (
        <span className={`text-sm ${(row.total_tax ?? 0) > 0 ? 'text-foreground' : 'text-muted-foreground'}`}>
          {(row.total_tax ?? 0) > 0 ? formatCurrency(row.total_tax!) : '—'}
        </span>
      ),
    },
    {
      key: 'net',
      label: t('finNet'),
      render: (row: Shift) => {
        const net = (row.total_sales ?? 0) - (row.total_refunds ?? 0)
        return <span className="text-sm font-bold text-blue-600 dark:text-blue-400">{formatCurrency(net)}</span>
      },
    },
    {
      key: 'status',
      label: t('labelStatus'),
      render: (row: Shift) => (
        <Badge variant={row.status === 'open' ? 'green' : 'gray'}>
          {row.status === 'open' ? t('shiftOpen') : t('shiftClosed')}
        </Badge>
      ),
    },
  ]

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header
        title={t('navFinancialReports')}
        subtitle={selectedOutlet ? t('financeSubtitleOutlet', { outlet: selectedOutlet.name }) : t('finPageSubtitle')}
      />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-6">

        {/* Summary Cards */}
        <div className="rounded-xl border border-border bg-card p-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <CalendarRange size={16} className="text-muted-foreground" />{t('labelPeriod')}
            {hasDateFilter && <button type="button" onClick={() => { setStartDate(''); setEndDate('') }} className="ml-auto text-xs font-medium text-muted-foreground hover:text-foreground" aria-label={t('txClearDateFilter')}><X size={16} /></button>}
          </div>
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
            <label className="min-w-0 space-y-1 text-xs text-muted-foreground">{t('cashDiscFrom')}
              <input type="date" value={startDate} max={endDate || undefined} onChange={e => setStartDate(e.target.value)} className="block min-w-0 w-full rounded-lg border border-border px-3 py-2 text-sm text-foreground" />
            </label>
            <label className="min-w-0 space-y-1 text-xs text-muted-foreground">{t('cashDiscTo')}
              <input type="date" value={endDate} min={startDate || undefined} onChange={e => setEndDate(e.target.value)} className="block min-w-0 w-full rounded-lg border border-border px-3 py-2 text-sm text-foreground" />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          <StatCard
            title={t('shiftTotalSales')}
            value={formatCurrency(totalSales)}
            icon={<TrendingUp size={20} />}
            color="green"
            loading={isLoading}
          />
          <StatCard
            title={t('finRefunds')}
            value={formatCurrency(totalRefunds)}
            icon={<ArrowDownCircle size={20} />}
            color="orange"
            loading={isLoading}
          />
          <StatCard
            title={t('finNetRevenue')}
            value={formatCurrency(netRevenue)}
            icon={<DollarSign size={20} />}
            color="blue"
            loading={isLoading}
          />
          <StatCard
            title={t('finTotalOpeningCash')}
            value={formatCurrency(totalOpenCash)}
            icon={<ArrowUpCircle size={20} />}
            color="purple"
            loading={isLoading}
          />
          <StatCard
            title={t('finTax')}
            value={formatCurrency(totalTax)}
            icon={<BookOpen size={20} />}
            color="orange"
            loading={isLoading}
          />
          <StatCard
            title={t('finOtherCashIn')}
            value={formatCurrency(totalCashIn)}
            icon={<ArrowUpCircle size={20} />}
            color="green"
            loading={isLoading}
          />
          <StatCard
            title={t('finCashOut')}
            value={formatCurrency(totalCashOut)}
            icon={<ArrowDownCircle size={20} />}
            color="orange"
            loading={isLoading}
          />
        </div>

        {/* Shift breakdown info */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 dark:bg-green-500/10 border border-green-100 rounded-xl text-xs text-green-700 dark:text-green-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-green-400" />
            {t('shiftOpenCount', { count: openShifts })}
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-muted border border-border rounded-xl text-xs text-muted-foreground font-medium">
            <span className="w-2 h-2 rounded-full bg-muted" />
            {t('shiftClosedCount', { count: closedShifts })}
          </div>
        </div>

        {/* QRIS & transfer — uang yang tidak lewat laci, jadi tidak tampak di
            angka per shift. Ikut rentang tanggal & outlet halaman ini. */}
        <NonCashPaymentReport outletId={selectedOutlet?.id} startDate={startDate} endDate={endDate} />

        {/* Shift Detail Table */}
        <div className="bg-card rounded-2xl border border-border">
          <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
            <div className="w-full min-w-0 xl:w-auto xl:flex-1">
              <p className="text-sm font-semibold text-foreground">{t('finPerShift')}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{t('finPerShiftDesc')}</p>
            </div>
            <ExportMenu rows={handleExport} filename="laporan-keuangan" title={t('navFinancialReports')} disabled={!shifts.length} />
            <ExportMenu rows={handleExportJurnal} filename="jurnal-akuntansi" title={t('exportJournal')} disabled={!shifts.length} label={t('exportJournal')} />
          </div>
          <DataTable
            columns={columns as never[]}
            data={shifts as never[]}
            loading={isLoading} error={error} onRetry={refetch}
            emptyMessage={t('finEmpty')}
          />
          <p className="px-5 py-3 text-xs text-muted-foreground">
            {t('finTaxNote')}
          </p>
        </div>

      </div>
    </div>
  )
}
