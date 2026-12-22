import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import EmptyState from '@/components/ui/EmptyState'
import { DataTable } from '@/components/ui/Table'
import ReportDateRange from '@/components/reports/ReportDateRange'
import api from '@/lib/axios'
import { getGymCheckIns, type CheckInRow } from '@/api/gym'
import { useOutletStore } from '@/store/outletStore'
import { activeLocale, t } from '@/lib/i18n'
import type { ApiResponse } from '@/types'
import { useIsSwim, ymd, ymdLabel } from './gymShared'

interface VisitDay { date: string; visits: number; members: number; denied: number }

const getGymVisits = (params: { from: string; to: string; outlet_id?: string }) =>
  api.get<ApiResponse<VisitDay[]>>('/gym/visits', { params }).then(r => r.data.data ?? [])

const clock = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

/** Sama dengan server: kunjungan yang dihitung = OK/DUPLICATE/OVERRIDE. */
const DENIED = (r: CheckInRow) => !['OK', 'DUPLICATE', 'OVERRIDE'].includes(r.result)

/**
 * Kunjungan — padanan layar Member › Kunjungan di aplikasi kasir: jumlah
 * masuk per hari (bawaan 30 hari terakhir); klik satu hari untuk melihat
 * siapa saja yang masuk dan siapa yang ditolak.
 */
export default function GymVisitsPage() {
  const swim = useIsSwim()
  const locale = activeLocale()
  const outletId = useOutletStore(s => s.selected?.id)
  const today = ymd(new Date())
  const [range, setRange] = useState(() => ({ from: ymd(new Date(Date.now() - 29 * 86_400_000)), to: today }))
  const [day, setDay] = useState<string | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gym-visits', range, outletId],
    queryFn: () => getGymVisits({ ...range, outlet_id: outletId }),
  })
  const days = data ?? []
  const total = days.reduce((s, d) => s + d.visits, 0)
  const peak = days.reduce((m, d) => Math.max(m, d.visits), 0)
  const spanDays = Math.max(1, Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000) + 1)
  const title = swim ? t('swimVisitsTitle') : t('gymVisitsTitle')
  const rows = [...days].sort((a, b) => b.date.localeCompare(a.date))

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={title} subtitle={t('gymVisitsHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <ReportDateRange from={range.from} to={range.to} maxDate={today} onChange={setRange} />
          {total > 0 && (
            <p className="text-sm font-semibold" data-gym-visits-summary>
              {t(swim ? 'swimVisitsSummary' : 'gymVisitsSummary', { total, avg: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(total / spanDays) })}
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <DataTable<VisitDay>
            data={rows} loading={isLoading} error={error} onRetry={() => void refetch()}
            emptySlot={<EmptyState title={t('gymNoVisits')} />}
            onRowClick={r => setDay(r.date)}
            exportOptions={{
              filename: `kunjungan-${range.from}-${range.to}`, title,
              subtitle: `${ymdLabel(range.from, locale)} – ${ymdLabel(range.to, locale)}`,
              rows: view => view.map(r => ({
                [t('gymColDate')]: r.date,
                [t('gymColVisits')]: r.visits,
                [t('gymColMembers')]: r.members,
                [t('gymColDenied')]: r.denied,
              })),
            }}
            columns={[
              { key: 'date', label: t('gymColDate'), render: r => ymdLabel(r.date, locale) },
              { key: 'visits', label: t('gymColVisits'), render: r => (
                <div className="flex min-w-40 items-center gap-3">
                  <div className="h-2.5 flex-1 overflow-hidden rounded bg-muted">
                    <div className="h-full rounded bg-primary" style={{ width: `${peak ? (r.visits / peak) * 100 : 0}%` }} />
                  </div>
                  <span className="w-16 text-right text-sm font-semibold tabular-nums">{t('gymVisitsCount', { count: r.visits })}</span>
                </div>
              ) },
              { key: 'members', label: t('gymColMembers') },
              { key: 'denied', label: t('gymColDenied'), render: r => r.denied ? <span className="text-destructive">{r.denied}</span> : '0' },
            ]}
          />
        </div>
      </div>
      {day && <VisitDayModal day={day} outletId={outletId} onClose={() => setDay(null)} />}
    </div>
  )
}

function VisitDayModal({ day, outletId, onClose }: { day: string; outletId?: string; onClose: () => void }) {
  const locale = activeLocale()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gym-checkins-day', day, outletId],
    // Server memotong 500 baris per permintaan; hari ramai diambil bertahap.
    queryFn: async () => {
      const items: CheckInRow[] = []
      for (let offset = 0; offset < 5000; offset += 500) {
        const page = await getGymCheckIns({ from: day, to: day, outlet_id: outletId, limit: 500, offset })
        items.push(...page.items)
        if (page.items.length < 500 || items.length >= page.total) break
      }
      return { items }
    },
  })
  return (
    <Modal open onClose={onClose} title={ymdLabel(day, locale)} size="lg">
      <DataTable<CheckInRow>
        data={data?.items ?? []} loading={isLoading} error={error} onRetry={() => void refetch()}
        emptySlot={<EmptyState title={t('gymNoVisits')} />}
        exportOptions={{
          filename: `kunjungan-${day}`, title: ymdLabel(day, locale), withTotal: false,
          rows: view => view.map(r => ({
            [t('gymColTime')]: clock(r.checked_in_at, locale),
            [t('gymColName')]: r.name,
            [t('gymColAccess')]: r.access_name ?? '',
            [t('gymColCoach')]: r.coach_name ?? '',
            [t('gymColResult')]: r.result,
          })),
        }}
        columns={[
          { key: 'checked_in_at', label: t('gymColTime'), render: r => clock(r.checked_in_at, locale) },
          { key: 'name', label: t('gymColName'), render: r => <span className="font-medium">{r.name}</span> },
          { key: 'access_name', label: t('gymColAccess'), render: r => r.access_name ?? '–' },
          { key: 'coach_name', label: t('gymColCoach'), render: r => r.coach_name ?? '–' },
          { key: 'result', label: t('gymColResult'), render: r => (
            <span className={DENIED(r) ? 'text-destructive font-medium' : 'text-muted-foreground'}>{r.result}</span>
          ) },
        ]}
      />
    </Modal>
  )
}
