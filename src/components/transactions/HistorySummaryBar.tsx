import type { ReactNode } from 'react'
import { Money as Banknote, Bank as Landmark, Qr as QrCode, Receipt, Wallet } from '@/components/icons/loka'
import type { HistoryMethodTotal, TransactionHistorySummary } from '@/api/transactions'
import { t } from '@/lib/i18n'
import { cn, formatCurrency } from '@/lib/utils'

const KNOWN = ['CASH', 'TRANSFER', 'QRIS'] as const

function methodLabel(code: string) {
  if (code === 'CASH') return t('payMethodCash')
  if (code === 'TRANSFER') return t('payMethodTransfer')
  if (code === 'QRIS') return 'QRIS'
  if (code === 'QRIS,TRANSFER') return t('payMethodNonCash')
  return code
}

const totalFor = (list: HistoryMethodTotal[], code: string) =>
  list.filter((m) => m.code === code).reduce((sum, m) => sum + m.total, 0)

const countFor = (list: HistoryMethodTotal[], code: string) =>
  list.filter((m) => m.code === code).reduce((sum, m) => sum + m.transaction_count, 0)

/**
 * Ringkasan di atas tabel Riwayat, mengikuti saringan yang aktif (tanggal,
 * outlet, metode bayar, pencarian). Angkanya dari server untuk seluruh nota,
 * bukan sepuluh baris di halaman ini.
 *
 * Asal-usulnya pertanyaan pelanggan: Tutup Kasir menulis tunai Rp480.000,
 * sementara di Riwayat hanya dua nota tunai yang terlihat (Rp470.000). Nota
 * ketiga ada di bawah, terselip di antara sepuluh nota transfer. Dengan
 * ringkasan ini, memilih Tunai langsung menampilkan Rp480.000 — angka yang
 * sama dengan Tutup Kasir — tanpa menjumlah sendiri.
 *
 * Rincian per metode bisa diklik untuk menyaring daftarnya. Bila omzet
 * disembunyikan dari karyawan, hanya jumlah nota yang tampil.
 */
function SummaryStat({ label, sub, tone = 'text-foreground', testId, children }: {
  label: string
  sub?: string
  tone?: string
  testId?: string
  children: ReactNode
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('mt-0.5 text-lg font-semibold leading-7 tabular-nums', tone)} data-testid={testId}>{children}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  )
}

export default function HistorySummaryBar({ summary, methodFilter, onPickMethod, revenueHidden }: {
  summary: TransactionHistorySummary | undefined
  methodFilter: string
  onPickMethod: (code: string) => void
  revenueHidden: boolean
}) {
  if (!summary) return null
  const byMethod = summary.paid_by_method ?? []
  const showRevenue = !revenueHidden
  const custom = byMethod.filter((m) => !(KNOWN as readonly string[]).includes(m.code) && m.total > 0)

  const pills: { code: string | null; label: string; total: number; count: number; icon: typeof Banknote }[] = [
    { code: 'CASH', label: t('payMethodCash'), total: totalFor(byMethod, 'CASH'), count: countFor(byMethod, 'CASH'), icon: Banknote },
    { code: 'TRANSFER', label: t('payMethodTransfer'), total: totalFor(byMethod, 'TRANSFER'), count: countFor(byMethod, 'TRANSFER'), icon: Landmark },
    { code: 'QRIS', label: 'QRIS', total: totalFor(byMethod, 'QRIS'), count: countFor(byMethod, 'QRIS'), icon: QrCode },
    // Metode buatan pemilik (mis. "Shopee") tampil dengan namanya sendiri;
    // penyaring server hanya mengenal tiga metode di atas, jadi tidak bisa diklik.
    ...custom.map((m) => ({ code: null, label: m.name || t('txSumOther'), total: m.total, count: m.transaction_count, icon: Wallet })),
  ].filter((p) => p.code === 'CASH' || p.code === 'TRANSFER' || p.total > 0)

  const paidTitle = methodFilter ? t('txSumPaidMethod', { method: methodLabel(methodFilter) }) : t('txSumPaid')

  return (
    <div className="border-t border-border px-4 py-3 space-y-3" data-testid="history-summary">
      {/* Semua angka memakai susunan yang sama (label, angka, keterangan) dan
          rata atas, supaya label dan angkanya sejajar dalam satu baris. */}
      <div className="flex flex-wrap items-start gap-x-10 gap-y-3">
        {showRevenue && (
          <SummaryStat label={paidTitle} sub={t('txSumPaidCount', { count: summary.paid_count })} testId="history-summary-paid">
            {formatCurrency(summary.paid_total)}
          </SummaryStat>
        )}
        <SummaryStat label={t('txSumCount')}>{summary.transaction_count}</SummaryStat>
        {summary.unpaid_count > 0 && (
          <SummaryStat label={t('txSumUnpaid')} sub={t('txSumUnpaidCount', { count: summary.unpaid_count })} tone="text-amber-700 dark:text-amber-400">
            {formatCurrency(summary.unpaid_amount)}
          </SummaryStat>
        )}
        {summary.void_count > 0 && (
          <SummaryStat label={t('txSumVoid')}>{summary.void_count}</SummaryStat>
        )}
      </div>

      {showRevenue && byMethod.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-2">
            {pills.map((p) => {
              const selected = p.code !== null && p.code === methodFilter
              const Icon = p.icon
              const body = (
                <>
                  <Icon size={14} className={selected ? 'text-primary' : 'text-muted-foreground'} />
                  <span className="text-muted-foreground">{p.label}</span>
                  <span className="font-semibold text-foreground tabular-nums">{formatCurrency(p.total)}</span>
                  <span className="text-[11px] text-muted-foreground">· {p.count}</span>
                </>
              )
              const cls = cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors',
                selected ? 'border-primary bg-primary/10' : 'border-border bg-card',
              )
              return p.code === null ? (
                <span key={`c-${p.label}`} className={cls}>{body}</span>
              ) : (
                <button
                  key={p.code}
                  type="button"
                  aria-pressed={selected}
                  // Klik metode yang sedang aktif = kembali ke semua metode.
                  onClick={() => onPickMethod(selected ? '' : p.code!)}
                  className={cn(cls, 'hover:bg-muted')}
                >
                  {body}
                </button>
              )
            })}
          </div>
          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Receipt size={12} /> {t('txSumPickHint')}
          </p>
        </div>
      )}
    </div>
  )
}
