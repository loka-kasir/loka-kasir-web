import { useEffect, useState, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Clock, Plus } from '@/components/icons/loka'
import { ActionButton, EditButton, DeleteButton } from '@/components/ui/RowActions'
import EmptyState from '@/components/ui/EmptyState'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import Badge from '@/components/ui/Badge'
import Pagination from '@/components/ui/Pagination'
import ShiftScheduleFormModal from '@/components/shifts/ShiftScheduleFormModal'
import ShiftDetailModal from '@/components/shifts/ShiftDetailModal'
import ShiftCashCorrectionModal from '@/components/shifts/ShiftCashCorrectionModal'
import { getShift, getShifts, getShiftSchedules, deleteShiftSchedule, forceCloseShift } from '@/api/shifts'
import { usePermissions } from '@/hooks/usePermissions'
import Modal from '@/components/ui/Modal'
import { useAuthStore } from '@/store/authStore'
import type { Shift, ShiftSchedule } from '@/types'
import { formatCurrency, formatDateTime, getErrorMessage } from '@/lib/utils'
import { isRevenueHidden } from '@/lib/revenueHidden'
import { t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'
import ExportMenu from '@/components/ui/ExportMenu'
import { TableSearchInput } from '@/components/ui/TableTools'

function pad(n: number) { return String(n).padStart(2, '0') }
function formatTime(hour: number, minute: number) { return `${pad(hour)}:${pad(minute)}` }

function alertBadge(status: string | null | undefined) {
  if (!status?.trim()) return <span className="text-muted-foreground">—</span>
  const map: Record<string, { label: string; variant: 'green' | 'blue' | 'yellow' | 'red' | 'gray' }> = {
    normal:       { label: t('shiftAlertNormal'),     variant: 'green' },
    '1_hour':     { label: t('shiftAlertOneHour'),    variant: 'blue' },
    '30_minutes': { label: t('shiftAlertThirtyMin'),  variant: 'yellow' },
    '5_minutes':  { label: t('shiftAlertFiveMin'),    variant: 'red' },
    shift_ended:  { label: t('shiftAlertEnded'),      variant: 'gray' },
  }
  const s = map[status] ?? { label: status, variant: 'gray' as const }
  return <Badge variant={s.variant}>{s.label}</Badge>
}

/**
 * `embedded` = dirender sebagai tab di dalam halaman Tim, yang sudah membawa
 * judulnya sendiri. Dua judul bertumpuk membuat kontennya terdorong ke bawah
 * dan halamannya terbaca seolah dua halaman berbeda saling menempel.
 */
export default function ShiftsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const fieldId = useId()
  const qc = useQueryClient()
  const { user } = useAuthStore()
  const { can } = usePermissions()
  const businessId = user?.business?.id ?? ''

  const [showForm, setShowForm] = useState(false)
  const [editSchedule, setEditSchedule] = useState<ShiftSchedule | null>(null)
  const [detailShift, setDetailShift] = useState<Shift | null>(null)
  const [correctionShift, setCorrectionShift] = useState<Shift | null>(null)
  const [forceCloseTarget, setForceCloseTarget] = useState<Shift | null>(null)
  const [forceCloseReason, setForceCloseReason] = useState('')
  const [shiftsPage, setShiftsPage] = useState(1)
  const shiftsLimit = 10
  // Saringan riwayat — dijalankan server (nama kasir, status, rentang tanggal buka).
  const [shiftSearch, setShiftSearch] = useState('')
  const [debouncedShiftSearch, setDebouncedShiftSearch] = useState('')
  const [shiftStatus, setShiftStatus] = useState('')
  const [shiftFrom, setShiftFrom] = useState('')
  const [shiftTo, setShiftTo] = useState('')
  useEffect(() => {
    const id = setTimeout(() => { setDebouncedShiftSearch(shiftSearch.trim()); setShiftsPage(1) }, 350)
    return () => clearTimeout(id)
  }, [shiftSearch])
  const shiftFilters = { search: debouncedShiftSearch || undefined, status: shiftStatus || undefined, start_date: shiftFrom || undefined, end_date: shiftTo || undefined }

  const { data: detailData, isError: detailError, isFetching: detailFetching } = useQuery({
    queryKey: ['shift-detail', detailShift?.id],
    queryFn: () => getShift(detailShift!.id),
    enabled: !!detailShift,
    staleTime: 0,
  })
  const loadedShift = detailData?.data.data

  const { data: shiftsData, isLoading: shiftsLoading } = useQuery({
    queryKey: ['shifts', { page: shiftsPage, limit: shiftsLimit, ...shiftFilters }],
    queryFn: () => getShifts({ page: shiftsPage, limit: shiftsLimit, ...shiftFilters }),
  })

  const { data: schedulesData, isLoading: schedulesLoading } = useQuery({
    queryKey: ['shift-schedules', businessId],
    queryFn: () => getShiftSchedules({ limit: 50 }),
    enabled: !!businessId,
  })

  const shifts: Shift[] = shiftsData?.data?.data?.results ?? []
  // Omzet disembunyikan pemilik untuk karyawan ini: kolom penjualan dan kas
  // seharusnya tidak ditampilkan (server sudah mengosongkannya).
  const revenueHidden = isRevenueHidden(shiftsData) || isRevenueHidden(detailData)
  const shiftsPagination = shiftsData?.data?.data
  const schedules: ShiftSchedule[] = schedulesData?.data?.data ?? []

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteShiftSchedule(id),
    onSuccess: () => { toast.success(t('scheduleDeleted')); qc.invalidateQueries({ queryKey: ['shift-schedules'] }) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  // Menutup paksa memakai izin otorisasi supervisor, bukan izin membuka kasir:
  // yang dilakukan di sini adalah menimpa pekerjaan orang lain.
  const canForceClose = can('pos.supervisor_override')

  const forceCloseMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => forceCloseShift(id, reason),
    onSuccess: () => {
      toast.success(t('shiftForceCloseSuccess'))
      setForceCloseTarget(null)
      setForceCloseReason('')
      qc.invalidateQueries({ queryKey: ['shifts'] })
      qc.invalidateQueries({ queryKey: ['dashboard-open-shifts'] })
      qc.invalidateQueries({ queryKey: ['shifts-financial'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const submitForceClose = () => {
    if (!forceCloseTarget) return
    if (forceCloseReason.trim().length < 3) {
      toast.error(t('shiftForceCloseReasonRequired'))
      return
    }
    forceCloseMut.mutate({ id: forceCloseTarget.id, reason: forceCloseReason.trim() })
  }

  const openCreate = () => { setEditSchedule(null); setShowForm(true) }
  const openEdit = (s: ShiftSchedule) => { setEditSchedule(s); setShowForm(true) }
  const closeForm = () => { setShowForm(false); setEditSchedule(null) }

  const handleDelete = async (s: ShiftSchedule) => {
    if (!await confirmDialog(t('confirmDeleteNamed', { name: s.name }), { confirmLabel: t('actionDelete'), danger: true })) return
    deleteMut.mutate(s.id)
  }

  const handleExportShifts = () => {
    const rows = shifts.map(s => ({
      [t('labelCashier')]: s.cashier?.name ?? '-',
      'Terminal': s.terminal?.name ?? '-',
      [t('labelOutlet')]: s.outlet?.name ?? '-',
      [t('shiftOpenedAt')]: formatDateTime(s.opened_at),
      [t('shiftClosedAt')]: s.closed_at ? formatDateTime(s.closed_at) : '-',
      ...(revenueHidden ? {} : {
        [t('shiftTotalSales')]: s.total_sales ?? 0,
        [t('shiftStaffSales')]: s.staff_sales ?? s.total_sales ?? 0,
      }),
      [t('shiftOpeningCash')]: s.opening_cash,
      ...(revenueHidden ? {} : { [t('shiftExpectedCash')]: s.expected_cash ?? '' }),
      [t('shiftActualCash')]: s.closing_cash ?? '',
      ...(revenueHidden ? {} : { [t('shiftCashDiff')]: s.discrepancy ?? '' }),
      [t('labelNote')]: s.notes ?? '',
      'Status': s.status === 'open' ? t('shiftOpen') : t('shiftClosed'),
    }))
    return rows
  }

  const shiftColumns = [
    {
      key: 'cashier',
      label: t('labelCashier'),
      render: (row: Shift) => (
        <div>
          <p className="font-medium text-foreground">{row.cashier?.name ?? '-'}</p>
          <p className="text-xs text-muted-foreground">{row.terminal?.name ?? '-'}</p>
        </div>
      ),
    },
    {
      key: 'outlet',
      label: t('labelOutlet'),
      render: (row: Shift) => <span className="text-sm text-muted-foreground">{row.outlet?.name ?? <span className="text-muted-foreground">—</span>}</span>,
    },
    {
      key: 'opened_at',
      label: t('finOpenedAt'),
      render: (row: Shift) => <span className="text-sm text-muted-foreground">{formatDateTime(row.opened_at)}</span>,
    },
    {
      key: 'closed_at',
      label: t('finClosedAt'),
      render: (row: Shift) => <span className="text-sm text-muted-foreground">{row.closed_at ? formatDateTime(row.closed_at) : '-'}</span>,
    },
    ...(revenueHidden ? [] : [
      {
        key: 'total_sales',
        label: t('shiftTotalSales'),
        render: (row: Shift) => <span className="font-semibold text-foreground">{formatCurrency(row.total_sales ?? 0)}</span>,
      },
    ]),
    {
      key: 'status',
      label: t('labelStatus'),
      render: (row: Shift) => (
        <Badge variant={row.status === 'open' ? 'green' : 'gray'}>{row.status === 'open' ? t('shiftOpen') : t('shiftClosed')}</Badge>
      ),
    },
    {
      key: 'alert_status',
      label: t('labelAlert'),
      render: (row: Shift) => alertBadge(row.alert_status),
    },
    {
      key: 'actions',
      label: t('labelAction'),
      render: (row: Shift) => (
        <div className="flex items-center gap-1">
          <ActionButton variant="edit"
            onClick={(e) => { e.stopPropagation(); setDetailShift(row) }}
          >
            {t('shiftDetailAction')}
          </ActionButton>
          {row.status === 'open' && canForceClose && (
            <ActionButton variant="delete"
              onClick={(e) => { e.stopPropagation(); setForceCloseTarget(row); setForceCloseReason('') }}
            >
              {t('shiftForceClose')}
            </ActionButton>
          )}
        </div>
      ),
    },
  ]

  const scheduleColumns = [
    {
      key: 'name',
      label: t('scheduleName'),
      render: (row: ShiftSchedule) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-50 dark:bg-blue-500/10 rounded-lg flex items-center justify-center shrink-0">
            <Clock size={14} className="text-blue-500 dark:text-blue-400" />
          </div>
          <p className="font-medium text-foreground">{row.name}</p>
        </div>
      ),
    },
    {
      key: 'hours',
      label: t('shiftWorkHours'),
      render: (row: ShiftSchedule) => (
        <span className="text-sm text-foreground font-mono">
          {formatTime(row.start_hour, row.start_minute)} → {formatTime(row.end_hour, row.end_minute)}
          {row.is_next_day && <span className="ml-1 text-xs text-amber-700 dark:text-amber-400">{t('shiftNextDay')}</span>}
        </span>
      ),
    },
    {
      key: 'is_active',
      label: t('labelStatus'),
      render: (row: ShiftSchedule) => (
        <Badge variant={row.is_active ? 'green' : 'red'}>{row.is_active ? t('statusActive') : t('statusInactiveShort')}</Badge>
      ),
    },
    {
      key: 'actions',
      label: '',
      render: (row: ShiftSchedule) => (
        <div className="flex items-center gap-1">
          <EditButton onClick={() => openEdit(row)} />
          <DeleteButton onClick={() => handleDelete(row)} />
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      {!embedded && (
        <Header title={t('navShifts')} subtitle={t('shiftPageSubtitle')} />
      )}
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-6">

        <div className="bg-card rounded-2xl border border-border">
          <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
            <Clock size={16} className="text-blue-500 dark:text-blue-400" />
            <span className="text-sm font-semibold text-foreground">{t('employeeShiftSchedule')}</span>
            <span className="text-xs text-muted-foreground">{t('scheduleCount', { count: schedules.length })}</span>
            <button onClick={openCreate} className="ml-auto flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition shrink-0">
              <Plus size={14} /> {t('scheduleAddShort')}
            </button>
          </div>
          <DataTable
            columns={scheduleColumns as never[]}
            data={schedules as never[]}
            loading={schedulesLoading}
            emptySlot={
              <EmptyState
                title={t('shiftScheduleEmpty')}
                description={t('shiftScheduleEmptyDesc')}
                action={{ label: t('scheduleCreate'), icon: <Plus size={14} />, onClick: openCreate }}
              />
            }
          />
        </div>

        <div className="bg-card rounded-2xl border border-border">
          <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
            <Clock size={16} className="text-muted-foreground" />
            <span className="text-sm font-semibold text-muted-foreground">{t('shiftSessionHistory')}</span>
            <span className="text-xs text-muted-foreground">{t('sessionCount', { count: shifts.length })}</span>
            <ExportMenu rows={handleExportShifts} filename="riwayat-shift" title={t('navShifts')} disabled={!shifts.length} className="ml-auto shrink-0" />
          </div>
          <div className="px-5 py-3 border-b border-border flex flex-wrap items-center gap-2" data-shift-filters>
            <TableSearchInput value={shiftSearch} onChange={setShiftSearch} />
            <select value={shiftStatus} onChange={e => { setShiftStatus(e.target.value); setShiftsPage(1) }} aria-label={t('labelStatus')}
              className="h-9 rounded-xl border border-border bg-card px-3 text-sm">
              <option value="">{t('labelAllStatus')}</option>
              <option value="open">{t('shiftOpen')}</option>
              <option value="closed">{t('shiftClosed')}</option>
            </select>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <input type="date" value={shiftFrom} max={shiftTo || undefined} onChange={e => { setShiftFrom(e.target.value); setShiftsPage(1) }} aria-label={t('shiftOpenedAt')}
                className="h-9 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 text-sm sm:flex-none" />
              <span className="text-xs text-muted-foreground">–</span>
              <input type="date" value={shiftTo} min={shiftFrom || undefined} onChange={e => { setShiftTo(e.target.value); setShiftsPage(1) }} aria-label={t('shiftClosedAt')}
                className="h-9 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 text-sm sm:flex-none" />
            </div>
          </div>
          <DataTable serverPaginated
            columns={shiftColumns as never[]}
            data={shifts as never[]}
            loading={shiftsLoading}
            emptySlot={
              <EmptyState
                title={t('shiftDataEmpty')}
                description={t('shiftDataEmptyDesc')}
              />
            }
          />
          {shiftsPagination && (
            <Pagination
              page={shiftsPage}
              total={shiftsPagination.total}
              limit={shiftsLimit}
              onChange={setShiftsPage}
            />
          )}
        </div>

      </div>

      <ShiftScheduleFormModal
        schedule={editSchedule}
        open={showForm}
        onClose={closeForm}
        onSuccess={closeForm}
      />

      <Modal
        open={!!forceCloseTarget}
        onClose={() => { setForceCloseTarget(null); setForceCloseReason('') }}
        title={t('shiftForceCloseTitle')}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t('shiftForceCloseBody', {
              cashier: forceCloseTarget?.cashier?.name ?? '-',
              terminal: forceCloseTarget?.terminal?.name ?? '-',
            })}
          </p>
          <div className="space-y-1.5">
            <label htmlFor={`${fieldId}-1`} className="text-sm font-medium text-foreground">{t('shiftForceCloseReason')}</label>
            <textarea id={`${fieldId}-1`}
              value={forceCloseReason}
              onChange={(e) => setForceCloseReason(e.target.value)}
              rows={3}
              maxLength={200}
              placeholder={t('shiftForceCloseReasonHint')}
              className="w-full px-3 py-2 text-sm bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/40"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => { setForceCloseTarget(null); setForceCloseReason('') }}
              className="px-4 py-2 text-sm font-medium text-muted-foreground border border-border rounded-xl hover:bg-muted transition"
            >
              {t('actionCancel')}
            </button>
            <button
              onClick={submitForceClose}
              disabled={forceCloseMut.isPending}
              className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-xl hover:bg-red-700 disabled:opacity-50 transition"
            >
              {t('shiftForceCloseConfirm')}
            </button>
          </div>
        </div>
      </Modal>

      {detailShift && (
        <ShiftDetailModal
          shift={loadedShift ?? detailShift}
          revenueHidden={revenueHidden}
          onClose={() => setDetailShift(null)}
          notice={detailError ? t('shiftDetailLoadFailed') : detailFetching ? t('shiftDetailLoading') : undefined}
          onCorrectCash={canForceClose && !detailFetching && !detailError && loadedShift?.status === 'closed' && loadedShift.closing_cash != null ? () => {
            setCorrectionShift(loadedShift)
            setDetailShift(null)
          } : undefined}
        />
      )}
      {correctionShift && <ShiftCashCorrectionModal shift={correctionShift}
        onClose={() => setCorrectionShift(null)} onSuccess={() => setCorrectionShift(null)} />}
    </div>
  )
}
