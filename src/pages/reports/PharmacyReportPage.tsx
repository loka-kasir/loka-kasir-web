import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import ReportDateRange from '@/components/reports/ReportDateRange'
import { getControlledLedger, getDrugClassReport, type ControlledLedgerRow, type DrugClassSalesRow } from '@/api/pharmacy'
import { useOutletStore } from '@/store/outletStore'
import { drugClassAccent } from '@/lib/constants'
import { monthStartISO } from '@/lib/reportRange'
import { formatCurrency, formatDate, todayISODate } from '@/lib/utils'
import { formatQuantity } from '@/lib/money'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

const classLabel = (c: string) => (c ? t(`drugClass${c}` as MessageKey) : t('pharmClassUnset'))

/**
 * Laporan Apotek — padanan layar di aplikasi kasir:
 * rekap penjualan per golongan obat, dan catatan keluar narkotika &
 * psikotropika (tanggal, batch, pasien, dokter, nomor resep) yang wajib
 * disimpan apotek untuk pelaporan.
 */
export default function PharmacyReportPage() {
  const outletId = useOutletStore(s => s.selected?.id)
  const [tab, setTab] = useState<'class' | 'controlled'>('class')
  const [range, setRange] = useState({ from: monthStartISO(), to: todayISODate() })
  const params = { outlet_id: outletId, start_date: range.from, end_date: range.to }

  const byClass = useQuery({
    queryKey: ['pharmacy-drug-class', params],
    queryFn: () => getDrugClassReport(params),
    select: r => r.data.data ?? [],
    enabled: tab === 'class',
  })
  const controlled = useQuery({
    queryKey: ['pharmacy-controlled', params],
    queryFn: () => getControlledLedger(params),
    select: r => r.data.data ?? [],
    enabled: tab === 'controlled',
  })
  const subtitle = `${formatDate(range.from)} – ${formatDate(range.to)}`

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('pharmReportTitle')} subtitle={t('pharmReportSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex gap-2">
            {(['class', 'controlled'] as const).map(k => (
              <button key={k} type="button" onClick={() => setTab(k)} data-pharm-tab={k}
                className={`px-3 py-1.5 text-sm rounded-full border ${tab === k ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
                {k === 'class' ? t('pharmReportByClassShort') : t('pharmReportControlledShort')}
              </button>
            ))}
          </div>
          <ReportDateRange from={range.from} to={range.to} maxDate={todayISODate()} onChange={setRange} />
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          {tab === 'class' ? (
            <DataTable<DrugClassSalesRow>
              data={byClass.data ?? []} loading={byClass.isLoading} error={byClass.error} onRetry={() => void byClass.refetch()}
              emptyMessage={t('pharmReportEmpty')}
              exportOptions={{
                filename: `penjualan-golongan-obat-${range.from}-${range.to}`, title: t('pharmReportByClass'), subtitle,
                rows: rows => rows.map(r => ({
                  [t('pharmDrugClass')]: classLabel(r.drug_class),
                  [t('pharmColItems')]: r.item_count,
                  [t('pharmColQtySold')]: r.quantity_sold,
                  [t('pharmColRevenue')]: r.revenue,
                })),
              }}
              columns={[
                { key: 'drug_class', label: t('pharmDrugClass'), sortValue: r => classLabel(r.drug_class), render: r => (
                  <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${drugClassAccent(r.drug_class)}`}>{classLabel(r.drug_class)}</span>
                ) },
                { key: 'item_count', label: t('pharmColItems'), render: r => formatQuantity(r.item_count) },
                { key: 'quantity_sold', label: t('pharmColQtySold'), render: r => formatQuantity(r.quantity_sold) },
                { key: 'revenue', label: t('pharmColRevenue'), render: r => <span className="font-semibold">{formatCurrency(r.revenue)}</span> },
              ]}
            />
          ) : (
            <DataTable<ControlledLedgerRow>
              data={controlled.data ?? []} loading={controlled.isLoading} error={controlled.error} onRetry={() => void controlled.refetch()}
              emptyMessage={t('pharmReportEmpty')}
              exportOptions={{
                filename: `obat-terkontrol-${range.from}-${range.to}`, title: t('pharmReportControlled'), subtitle, withTotal: false,
                rows: rows => rows.map(r => ({
                  [t('pharmColDate')]: formatDate(r.date),
                  [t('pharmColBill')]: r.bill_number,
                  [t('pharmProduct')]: r.product_name,
                  [t('pharmDrugClass')]: classLabel(r.drug_class),
                  [t('pharmBatchCode')]: r.batch_code,
                  [t('pharmExpiryDate')]: r.expiry_date ? formatDate(r.expiry_date) : '',
                  [t('pharmQuantity')]: r.quantity,
                  [t('pharmColPatient')]: r.patient_name,
                  [t('pharmColDoctor')]: r.doctor_name,
                  [t('pharmColPrescription')]: r.prescription_number,
                })),
              }}
              columns={[
                { key: 'date', label: t('pharmColDate'), render: r => <div><p>{formatDate(r.date)}</p><p className="font-mono text-xs text-muted-foreground">{r.bill_number}</p></div> },
                { key: 'product_name', label: t('pharmProduct'), render: r => (
                  <div><p className="font-medium">{r.product_name}</p><p className="text-xs text-muted-foreground">{classLabel(r.drug_class)}</p></div>
                ) },
                { key: 'batch_code', label: t('pharmBatchCode'), render: r => (
                  <div><p>{r.batch_code || '—'}</p>{r.expiry_date && <p className="text-xs text-muted-foreground">{formatDate(r.expiry_date)}</p>}</div>
                ) },
                { key: 'quantity', label: t('pharmQuantity'), render: r => formatQuantity(r.quantity) },
                { key: 'patient_name', label: t('pharmColPatient') },
                { key: 'doctor_name', label: t('pharmColDoctor') },
                { key: 'prescription_number', label: t('pharmColPrescription') },
              ]}
            />
          )}
        </div>
      </div>
    </div>
  )
}
