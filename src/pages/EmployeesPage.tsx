import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, Plus, Key as KeyRound } from '@/components/icons/loka'
import { EditButton, DeleteButton } from '@/components/ui/RowActions'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import EmptyState from '@/components/ui/EmptyState'
import Pagination from '@/components/ui/Pagination'
import Badge from '@/components/ui/Badge'
import EmployeeFormModal from '@/components/employees/EmployeeFormModal'
import ResetPinModal from '@/components/employees/ResetPinModal'
import { useCanPurchase } from '@/hooks/useAccountingAddon'
import UserQuotaSection, { UserAddonPickerModal } from '@/components/membership/UserQuotaSection'
import PaymentOrderModal from '@/components/ui/PaymentOrderModal'
import { getEmployees, deleteEmployee } from '@/api/employees'
import { getActiveMembership } from '@/api/membership'
import { createPaymentOrder, type CreatePaymentOrderPayload } from '@/api/payment'
import { usePaymentMethodPicker, PaymentPickCancelled } from '@/components/ui/PaymentMethodPicker'
import { getShiftSchedules } from '@/api/shifts'
import { getRoles } from '@/api/master'
import { useAuthStore } from '@/store/authStore'
import type { Employee, PaymentOrder, Role, ShiftSchedule } from '@/types'
import { formatDate, getErrorMessage, toTitleCase } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'
import { roleLabel } from '@/lib/roles'
import { useBusinessOutlets } from '@/hooks/useBusinessOutlets'
import { assignedOutletNames, roleAlwaysAllOutlets } from '@/lib/employeeOutlets'

/**
 * `embedded` = dirender sebagai tab di dalam halaman Tim, yang sudah membawa
 * judulnya sendiri. Dua judul bertumpuk membuat kontennya terdorong ke bawah
 * dan halamannya terbaca seolah dua halaman berbeda saling menempel.
 */
export default function EmployeesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const qc = useQueryClient()
  const { user } = useAuthStore()
  const businessId = user?.business?.id ?? ''

  const [page, setPage] = useState(1)
  const canPurchase = useCanPurchase()
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editEmployee, setEditEmployee] = useState<Employee | null>(null)
  const [resetPinEmployee, setResetPinEmployee] = useState<Employee | null>(null)
  const [paymentOrder, setPaymentOrder] = useState<PaymentOrder | null>(null)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [paymentTitle, setPaymentTitle] = useState('')
  const [pendingEmployeeName, setPendingEmployeeName] = useState<string | null>(null)
  const [addonEmployee, setAddonEmployee] = useState<Employee | null>(null)

  const { data: membershipData } = useQuery({
    queryKey: ['membership'],
    queryFn: () => getActiveMembership(),
    enabled: !!businessId,
  })
  const userQuota = membershipData?.data?.data?.user_quota ?? null

  const methodPicker = usePaymentMethodPicker()
  const createAddonOrderMut = useMutation({
    // Kanal Duitku dipilih dulu (API v2); kosong → halaman checkout Duitku.
    mutationFn: async (payload: CreatePaymentOrderPayload) => {
      const payment_method = await methodPicker.pick()
      return createPaymentOrder(payment_method ? { ...payload, payment_method } : payload)
    },
    onSuccess: (res) => {
      setPaymentOrder(res.data.data)
      setPaymentOpen(true)
    },
    onError: (err) => {
      if (!(err instanceof PaymentPickCancelled)) toast.error(getErrorMessage(err))
      if (pendingEmployeeName) {
        toast(t('uqSavedInactivePending', { name: pendingEmployeeName }))
        setPendingEmployeeName(null)
      }
    },
  })

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['employees', { page, limit: 10, search }],
    queryFn: () => getEmployees({ page, limit: 10, search: search || undefined }),
  })

  const { data: rolesData } = useQuery({
    queryKey: ['roles'],
    queryFn: () => getRoles(),
    staleTime: 5 * 60_000,
  })

  const { data: schedulesData } = useQuery({
    queryKey: ['shift-schedules', businessId],
    queryFn: () => getShiftSchedules({ limit: 50 }),
    enabled: !!businessId,
    staleTime: 60_000,
  })

  const employees = data?.data?.data ?? []
  const pagination = data?.data?.pagination
  const roles: Role[] = rolesData?.data?.data ?? []
  const schedules: ShiftSchedule[] = schedulesData?.data?.data ?? []

  // Kolom outlet hanya berarti bila bisnisnya punya lebih dari satu outlet.
  const { outlets } = useBusinessOutlets()
  const showOutletColumn = outlets.length > 1

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteEmployee(id),
    onSuccess: () => {
      toast.success(t('employeeDeleted'))
      qc.invalidateQueries({ queryKey: ['employees'] })
      qc.invalidateQueries({ queryKey: ['membership'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const openCreate = () => { setEditEmployee(null); setShowForm(true) }
  const openEdit = (e: Employee) => { setEditEmployee(e); setShowForm(true) }
  const closeForm = () => { setShowForm(false); setEditEmployee(null) }

  const handleDelete = async (e: Employee) => {
    if (!await confirmDialog(t('confirmDeleteNamed', { name: e.name }), { confirmLabel: t('actionDelete'), danger: true })) return
    deleteMut.mutate(e.id)
  }

  const columns = [
    {
      key: 'name',
      label: t('navEmployees'),
      render: (row: Employee) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center text-primary font-semibold text-sm shrink-0">
            {row.name?.[0]?.toUpperCase() ?? 'K'}
          </div>
          <div>
            <p className="font-medium text-foreground">{row.name}</p>
            {/* Nama masuk berdiri di barisnya sendiri, bukan menggantikan
                nomor telepon: pemilik yang membuka daftar ini biasanya sedang
                ditanya kasirnya "saya masuk pakai apa?", dan itulah satu-satunya
                jawaban yang tidak bisa ia karang sendiri — server yang
                membuatnya. */}
            {row.username && (
              <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">{row.username}</p>
            )}
            {(row.phone_number || row.email) && <p className="text-xs text-muted-foreground">{row.phone_number || row.email}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      label: t('employeeRole'),
      render: (row: Employee) => <Badge variant="gray">{roleLabel(row.role) || '-'}</Badge>,
    },
    ...(showOutletColumn ? [{
      key: 'outlet_ids',
      label: t('employeeOutletsColumn'),
      render: (row: Employee) => {
        // OWNER/ADMIN selalu ke semua outlet di server, apa pun penugasannya.
        const names = roleAlwaysAllOutlets(row.role?.code) ? null : assignedOutletNames(row.outlet_ids, outlets)
        const text = names === null ? t('employeeOutletsAll') : (names.map(toTitleCase).join(', ') || '—')
        return (
          <span className="block max-w-[12rem] truncate text-sm text-muted-foreground" title={text}>{text}</span>
        )
      },
    }] : []),
    {
      key: 'shift_schedule',
      label: t('employeeShiftSchedule'),
      render: (row: Employee) => (
        <span className="text-sm text-muted-foreground">{row.shift_schedule?.name ?? <span className="text-muted-foreground">—</span>}</span>
      ),
    },
    {
      key: 'is_active',
      label: t('labelStatus'),
      render: (row: Employee) => (
        <Badge variant={row.is_active ? 'green' : 'red'}>{row.is_active ? t('statusActive') : t('statusInactiveShort')}</Badge>
      ),
    },
    {
      key: 'created_at',
      label: t('labelAddedOn'),
      render: (row: Employee) => <span className="text-xs text-muted-foreground">{formatDate(row.created_at)}</span>,
    },
    {
      key: 'actions',
      label: '',
      render: (row: Employee) => (
        <div className="flex items-center gap-1">
          <button onClick={(e) => { e.stopPropagation(); setResetPinEmployee(row) }}
            className="p-1.5 text-muted-foreground hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 rounded-lg transition" title={t('employeeNewPin')} aria-label={t('employeeNewPin')}>
            <KeyRound size={14} />
          </button>
          <EditButton onClick={() => openEdit(row)} />
          <DeleteButton onClick={() => handleDelete(row)} />
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      {!embedded && (
        <Header title={t('navEmployees')} subtitle={t('employeePageSubtitle')} />
      )}
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <UserQuotaSection
          quota={userQuota}
          compact
          busy={createAddonOrderMut.isPending}
          onBuySlots={!canPurchase ? undefined : (qty, months, title) => {
            setPendingEmployeeName(null)
            setPaymentTitle(title)
            createAddonOrderMut.mutate({
              business_id: businessId,
              type: 'user_addon',
              quantity: qty,
              months,
              plan: `user-addon:${qty}:${months}`,
              email: user?.email ?? '',
            })
          }}
        />
        <div className="bg-card rounded-2xl border border-border">
          <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-auto sm:max-w-xs sm:flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder={t('employeeSearch')}
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <p className="text-sm text-muted-foreground ml-auto shrink-0">
              {t('totalColon')} <span className="font-semibold text-foreground">{pagination?.total ?? 0}</span>
            </p>
            <button onClick={openCreate} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition shrink-0">
              <Plus size={14} /> {t('employeeAdd')}
            </button>
          </div>
          <DataTable serverPaginated
            columns={columns as never[]}
            data={employees as never[]}
            loading={isLoading} error={error} onRetry={refetch}
            emptySlot={
              <EmptyState
                title={t('employeeEmpty')}
                description={t('employeeEmptyDesc')}
                action={{ label: t('employeeAdd'), icon: <Plus size={14} />, onClick: openCreate }}
              />
            }
          />
          <Pagination page={page} total={pagination?.total ?? 0} limit={10} onChange={setPage} />
        </div>
      </div>

      <EmployeeFormModal
        employee={editEmployee}
        roles={roles}
        schedules={schedules}
        open={showForm}
        onClose={closeForm}
        onSuccess={closeForm}
        userQuota={userQuota}
        onRequireUserAddon={(saved, quota) => {
          if ((quota.remaining_addon_months ?? 1) > 1) {
            setAddonEmployee(saved)
            return
          }
          setPendingEmployeeName(saved.name)
          setPaymentTitle(t('uqAddonPayForEmployee', { name: saved.name }))
          createAddonOrderMut.mutate({
            business_id: businessId,
            type: 'user_addon',
            reference_id: saved.id,
            quantity: 1,
            months: 1,
            plan: 'user-addon:1:1',
            email: user?.email ?? '',
          })
        }}
      />

      {userQuota && addonEmployee && (
        <UserAddonPickerModal
          open={!!addonEmployee}
          onClose={() => {
            const name = addonEmployee.name
            setAddonEmployee(null)
            toast(t('uqSavedInactivePending', { name }))
          }}
          quota={userQuota}
          fixedQty={1}
          employeeName={addonEmployee.name}
          busy={createAddonOrderMut.isPending}
          onConfirm={(_qty, months, title) => {
            const emp = addonEmployee
            setAddonEmployee(null)
            setPendingEmployeeName(emp.name)
            setPaymentTitle(title)
            createAddonOrderMut.mutate({
              business_id: businessId,
              type: 'user_addon',
              reference_id: emp.id,
              quantity: 1,
              months,
              plan: `user-addon:1:${months}`,
              email: user?.email ?? '',
            })
          }}
        />
      )}

      {methodPicker.element}
      <PaymentOrderModal
        open={paymentOpen}
        order={paymentOrder}
        title={paymentTitle}
        onClose={() => {
          setPaymentOpen(false)
          setPaymentOrder(null)
          setPendingEmployeeName(null)
        }}
        invalidateKeys={[['employees'], ['membership'], ['upgrade-preview']]}
        onPaymentFailed={() => {
          if (pendingEmployeeName) {
            toast(t('uqSavedInactivePending', { name: pendingEmployeeName }))
            setPendingEmployeeName(null)
          }
        }}
      />

      {resetPinEmployee && (
        <ResetPinModal employee={resetPinEmployee} onClose={() => setResetPinEmployee(null)} />
      )}
    </div>
  )
}
