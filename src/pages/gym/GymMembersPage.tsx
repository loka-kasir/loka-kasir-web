import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import { getGymMembers, type MemberListRow } from '@/api/gym'
import { activeLocale, t } from '@/lib/i18n'
import { toTitleCase } from '@/lib/utils'
import { MemberStatusBadge } from './MemberStatusBadge'
import { inputCls, membersTitle, useIsSwim, ymdLabel } from './gymShared'

const TABS = [
  { status: 'ACTIVE', key: 'active' },
  { status: 'EXPIRING', key: 'expiring' },
  { status: 'EXPIRED', key: 'expired' },
  { status: 'FROZEN', key: 'frozen' },
] as const

/** Daftar member/murid — sama dengan menu Member/Murid di aplikasi kasir:
 *  per paket, status, masa aktif, coach, dan kunjungan terakhir. */
export default function GymMembersPage() {
  const swim = useIsSwim()
  const navigate = useNavigate()
  const locale = activeLocale()
  const [status, setStatus] = useState<string>('ACTIVE')
  const [q, setQ] = useState('')

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['gym-members', status, q],
    queryFn: () => getGymMembers({ status, q: q.trim() || undefined, limit: 200 }),
  })
  const counts = data?.counts

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={membersTitle(swim)} subtitle={t('gmMembersHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {TABS.map(tab => (
            <button key={tab.status} type="button" onClick={() => setStatus(tab.status)}
              data-gym-tab={tab.status}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${status === tab.status
                ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
              {t(`gmTab_${tab.key}`)}{counts ? ` (${counts[tab.key]})` : ''}
            </button>
          ))}
          <input className={`${inputCls} md:ml-auto md:max-w-xs`} placeholder={t('gmSearch')}
            value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <DataTable<MemberListRow> framed searchable={false}
          loading={isLoading}
          error={isError}
          onRetry={() => void refetch()}
          data={data?.items ?? []}
          emptyMessage={t('gmNoMembers')}
          onRowClick={row => navigate(`/gym/members/${row.customer_id}`)}
          columns={[
            { key: 'name', label: t('gmName'), render: r => (
              <div>
                <p className="font-semibold">{toTitleCase(r.name)}</p>
                {r.phone && <p className="text-xs text-muted-foreground">{r.phone}</p>}
              </div>
            ) },
            { key: 'package', label: t('gmPackage'), render: r => toTitleCase(r.access_name) },
            { key: 'status', label: t('gmStatus'), render: r => <MemberStatusBadge status={r.status} /> },
            { key: 'until', label: t('gmActiveUntil'), render: r => (
              <span>{ymdLabel(r.active_until, locale)}{r.days_left > 0 ? ` · ${t('gmDaysLeft', { n: r.days_left })}` : ''}</span>
            ) },
            { key: 'coach', label: t('gmCoach'), render: r => r.coach_name ? toTitleCase(r.coach_name) : '–' },
            { key: 'last', label: t('gmLastVisit'), render: r => r.last_check_in
              ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(r.last_check_in)) : '–' },
          ]}
        />
      </div>
    </div>
  )
}
