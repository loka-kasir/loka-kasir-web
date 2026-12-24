import { useState, useId } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useKeysetPager } from '@/lib/keyset'
import { Search, Smartphone } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import Badge from '@/components/ui/Badge'
import Pagination from '@/components/ui/Pagination'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { getAttendances } from '@/api/attendance'
import { getEmployees } from '@/api/employees'
import { getMyOutlets } from '@/api/outlets'
import type { Attendance, AttendanceFilterParams, AttendanceStatus } from '@/types'
import { formatDateTime } from '@/lib/utils'
import { t } from '@/lib/i18n'
import ExportMenu from '@/components/ui/ExportMenu'

// ─── helpers ─────────────────────────────────────────────────────────────────

function statusBadge(status: AttendanceStatus) {
  return status === 'ONTIME'
    ? <Badge variant="green">{t('attOnTime')}</Badge>
    : <Badge variant="yellow">{t('attLate')}</Badge>
}

function actionBadge(clockOut: string | null) {
  return clockOut
    ? <Badge variant="gray">{t('attClockOut')}</Badge>
    : <Badge variant="blue">{t('attClockIn')}</Badge>
}

// ─── Component ───────────────────────────────────────────────────────────────

/**
 * `embedded` = dirender sebagai tab di dalam halaman Tim, yang sudah membawa
 * judulnya sendiri. Dua judul bertumpuk membuat kontennya terdorong ke bawah
 * dan halamannya terbaca seolah dua halaman berbeda saling menempel.
 */
export default function AttendancePage({ embedded = false }: { embedded?: boolean } = {}) {
  const fieldId = useId()
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState<Omit<AttendanceFilterParams, 'page' | 'limit'>>({
    start_date: '',
    end_date: '',
    outlet_id: '',
    employee_id: '',
    employee_name: '',
    status: '',
  })

  const params: AttendanceFilterParams = {
    ...filters,
    page,
    limit: 20,
  }

  // Halaman berurutan memakai cursor keyset (lib/keyset.ts) — tidak ada OFFSET.
  const pager = useKeysetPager(JSON.stringify(filters))
  const { data: res, isLoading } = useQuery({
    queryKey: ['attendances', params],
    queryFn: async () => {
      const r = await getAttendances({ ...params, cursor: pager.cursorFor(page) })
      pager.record(page, r.data.pagination?.next_cursor, r.data.pagination?.total)
      return r.data
    },
  })

  const { data: employeesRes } = useQuery({
    queryKey: ['employees-picker'],
    queryFn: () => getEmployees({ limit: 200 }).then((r) => r.data),
  })

  const { data: outletsRes } = useQuery({
    queryKey: ['outlets-picker'],
    queryFn: () => getMyOutlets().then((r) => r.data),
  })

  const rows = res?.data ?? []
  const pagination = res?.pagination ? { ...res.pagination, total: pager.total(res.pagination.total) } : undefined

  function handleFilterChange(key: keyof typeof filters, value: string) {
    setFilters((f) => ({ ...f, [key]: value }))
    setPage(1)
  }

  function handleExport() {
    if (!rows.length) return []
    const csvRows = rows.map((a) => ({
      // Judul kolom berkas ekspor ikut bahasa dasbor — kunci terhitung.
      [t('navEmployees')]: a.employee?.name ?? a.employee_id,
      [t('labelRole')]: a.employee?.role ?? '',
      [t('labelOutlet')]: a.outlet?.name ?? '',
      [t('labelActions')]: a.clock_out ? t('attClockOut') : t('attClockIn'),
      [t('attClockInTime')]: formatDateTime(a.clock_in),
      [t('attClockOutTime')]: a.clock_out ? formatDateTime(a.clock_out) : '',
      [t('labelDuration')]: a.duration,
      [t('labelStatus')]: a.status,
      [t('labelPhoto')]: a.local_image_path ? t('attPhotoOnDevice') : '-',
      [t('labelNote')]: a.notes ?? '',
    }))
    return csvRows
  }

  const columns = [
    {
      key: 'employee',
      label: t('navEmployees'),
      render: (row: Attendance) => (
        <div>
          <div className="font-medium text-foreground">{row.employee?.name ?? row.employee_id}</div>
          <div className="text-xs text-muted-foreground">{row.employee?.role ?? ''}</div>
        </div>
      ),
    },
    {
      key: 'outlet',
      label: t('labelOutlet'),
      render: (row: Attendance) => (
        <span className="text-muted-foreground">{row.outlet?.name ?? '-'}</span>
      ),
    },
    {
      key: 'action',
      label: t('labelActions'),
      render: (row: Attendance) => actionBadge(row.clock_out),
    },
    {
      key: 'clock_in',
      label: t('attClockIn'),
      render: (row: Attendance) => (
        <span className="text-foreground text-xs whitespace-nowrap">{formatDateTime(row.clock_in)}</span>
      ),
    },
    {
      key: 'clock_out',
      label: t('attClockOut'),
      render: (row: Attendance) =>
        row.clock_out
          ? <span className="text-foreground text-xs whitespace-nowrap">{formatDateTime(row.clock_out)}</span>
          : <span className="text-muted-foreground text-xs">-</span>,
    },
    {
      key: 'duration',
      label: t('labelDuration'),
      render: (row: Attendance) => (
        <span className="text-muted-foreground text-xs">{row.duration || '-'}</span>
      ),
    },
    {
      key: 'status',
      label: t('labelStatus'),
      render: (row: Attendance) => statusBadge(row.status),
    },
    {
      key: 'photo',
      label: t('labelPhoto'),
      render: (row: Attendance) =>
        row.local_image_path ? (
          <span
            className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400"
            title={t('attPhotoStoredOnDevice')}
          >
            <Smartphone size={12} />
            {t('attOnDevice')}
          </span>
        ) : (
          <span className="text-muted-foreground text-xs">-</span>
        ),
    },
  ]

  return (
    <div className="flex flex-col h-full">
      {!embedded && (
        <Header title={t('navAttendance')} subtitle={t('attPageSubtitle')} />
      )}

      <div className="page-content flex-1 min-h-0 min-w-0 overflow-auto p-4 md:p-6 space-y-4">
        {/* ── Filters ─────────────────────────────────────────────────────── */}
        <div className="bg-card rounded-2xl border border-border p-4">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {/* Start date */}
            <div>
              <label htmlFor={`${fieldId}-1`} className="block text-xs font-medium text-muted-foreground mb-1">{t('labelFromDateShort')}</label>
              <input id={`${fieldId}-1`}
                type="date"
                value={filters.start_date}
                onChange={(e) => handleFilterChange('start_date', e.target.value)}
                className="w-full rounded-xl border border-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* End date */}
            <div>
              <label htmlFor={`${fieldId}-2`} className="block text-xs font-medium text-muted-foreground mb-1">{t('labelToDateShort')}</label>
              <input id={`${fieldId}-2`}
                type="date"
                value={filters.end_date}
                onChange={(e) => handleFilterChange('end_date', e.target.value)}
                className="w-full rounded-xl border border-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Outlet */}
            <div>
              <label htmlFor={`${fieldId}-3`} className="block text-xs font-medium text-muted-foreground mb-1">{t('labelOutlet')}</label>
              <SearchableSelect id={`${fieldId}-3`}
                value={filters.outlet_id ?? ''}
                onChange={(v) => handleFilterChange('outlet_id', v)}
                options={[
                  { value: '', label: t('labelAllOutlets') },
                  ...(outletsRes?.data && Array.isArray(outletsRes.data) ? outletsRes.data.map((o) => ({ value: o.id, label: o.name })) : []),
                ]}
                clearable={false}
                label={t('labelOutlet')}
                className="w-full"
              />
            </div>

            {/* Search nama karyawan */}
            <div>
              <label htmlFor={`${fieldId}-4`} className="block text-xs font-medium text-muted-foreground mb-1">{t('attSearchName')}</label>
              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input id={`${fieldId}-4`}
                  type="text"
                  value={filters.employee_name}
                  onChange={(e) => handleFilterChange('employee_name', e.target.value)}
                  placeholder={t('attNamePlaceholder')}
                  className="w-full rounded-xl border border-border pl-8 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Employee dropdown */}
            <div>
              <label htmlFor={`${fieldId}-5`} className="block text-xs font-medium text-muted-foreground mb-1">{t('navEmployees')}</label>
              <SearchableSelect id={`${fieldId}-5`}
                value={filters.employee_id ?? ''}
                onChange={(v) => handleFilterChange('employee_id', v)}
                options={[
                  { value: '', label: t('attAllStaff') },
                  ...(employeesRes?.data ?? []).map((emp) => ({ value: emp.id, label: emp.name })),
                ]}
                clearable={false}
                label={t('navEmployees')}
                className="w-full"
              />
            </div>

            {/* Status */}
            <div>
              <label htmlFor={`${fieldId}-6`} className="block text-xs font-medium text-muted-foreground mb-1">{t('labelStatus')}</label>
              <SearchableSelect id={`${fieldId}-6`}
                value={filters.status ?? ''}
                onChange={(v) => handleFilterChange('status', v as AttendanceStatus | '')}
                options={[
                  { value: '', label: t('labelAllStatus') },
                  { value: 'ONTIME', label: t('attOnTime') },
                  { value: 'LATE', label: t('attLate') },
                ]}
                clearable={false}
                label={t('labelStatus')}
                className="w-full"
              />
            </div>
          </div>
        </div>

        {/* ── Table ────────────────────────────────────────────────────────── */}
        <div className="bg-card rounded-2xl border border-border">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <div className="text-sm text-muted-foreground">
              {pagination ? t('rowCountData', { count: pagination.total }) : ''}
            </div>
            <ExportMenu rows={handleExport} filename="absensi" title={t('navAttendance')} disabled={!rows.length} />
          </div>

          <DataTable<Attendance> serverPaginated
            columns={columns}
            data={rows}
            loading={isLoading}
            emptyMessage={t('attEmpty')}
          />

          {pagination && (
            <Pagination
              page={page}
              total={pagination.total}
              limit={20}
              onChange={setPage}
            />
          )}
        </div>

        {/* ── Info note ────────────────────────────────────────────────────── */}
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <Smartphone size={12} />
          {t('attPhotoOnDeviceNote')}
        </p>
      </div>
    </div>
  )
}
