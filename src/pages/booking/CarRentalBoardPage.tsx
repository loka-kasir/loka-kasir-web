import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Header from '@/components/layout/Header'
import OutletRequiredState from '@/components/ui/OutletRequiredState'
import { DataTable } from '@/components/ui/Table'
import { getSchedule, isDailyUnit, type Booking } from '@/api/booking'
import { useOutletStore } from '@/store/outletStore'
import { formatCurrency, toTitleCase } from '@/lib/utils'
import { activeLocale, t } from '@/lib/i18n'

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Papan Rental Mobil di web — sewa per unit pada satu tanggal, sama dengan
 *  papan di aplikasi. Serah terima & pengembalian (foto, BBM, denda, jaminan)
 *  tetap dari aplikasi kasir karena menyentuh kas shift. */
export default function CarRentalBoardPage() {
  const outletId = useOutletStore(s => s.selected?.id) ?? ''
  const locale = activeLocale()
  const [date, setDate] = useState(ymd(new Date()))
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['car-board', outletId, date],
    queryFn: () => getSchedule(outletId, date).then(r => r.data.data!),
    enabled: !!outletId,
    refetchInterval: 30_000,
  })
  const units = (data?.courts ?? []).filter(isDailyUnit)
  const unitIds = new Set(units.map(u => u.id))
  const rows = (data?.bookings ?? []).filter(b => unitIds.has(b.court_id))
  const unitName = (id: string) => units.find(u => u.id === id)?.name ?? '–'
  const when = (s: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(s))
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('crbTitle')} subtitle={t('crbHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        {!outletId ? <OutletRequiredState /> : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <input type="date" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" value={date} onChange={e => setDate(e.target.value)} />
              <p className="text-sm text-muted-foreground">{t('crbSummary', { units: units.length, rented: new Set(rows.filter(r => r.status !== 'cancelled').map(r => r.court_id)).size })}</p>
            </div>
            <DataTable<Booking> framed
              loading={isLoading} error={isError} onRetry={() => void refetch()} data={rows} emptyMessage={t('crbEmpty')}
              columns={[
                { key: 'unit', label: t('crUnitName'), render: b => toTitleCase(unitName(b.court_id)) },
                { key: 'cust', label: t('qtRecipient'), render: b => <div><p>{toTitleCase(b.customer_name)}</p>{b.customer_phone && <p className="text-xs text-muted-foreground">{b.customer_phone}</p>}</div> },
                { key: 'time', label: t('crbPeriod'), render: b => `${when(b.starts_at)} – ${when(b.ends_at)}` },
                { key: 'total', label: t('qtTotal'), render: b => formatCurrency(b.total_price) },
                { key: 'status', label: t('gmStatus'), render: b => b.status },
              ]}
            />
          </>
        )}
      </div>
    </div>
  )
}
