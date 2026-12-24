import { useState, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, Plus, Phone, Mail, Pin as MapPin, Note as StickyNote, Gift, CreditCard, CalendarClock, Hourglass } from '@/components/icons/loka'
import { EditButton, DeleteButton } from '@/components/ui/RowActions'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import Badge from '@/components/ui/Badge'
import Pagination from '@/components/ui/Pagination'
import CustomerFormModal from '@/components/customers/CustomerFormModal'
import CustomerLoyaltyModal from '@/components/customers/CustomerLoyaltyModal'
import PackageBalancesModal from '@/components/customers/PackageBalancesModal'
import MemberCardPoolModal from '@/components/customers/MemberCardPoolModal'
import Modal from '@/components/ui/Modal'
import { getCustomersByBusiness, deleteCustomer, setCustomerRegisteredAt } from '@/api/customers'
import { useAuthStore } from '@/store/authStore'
import { usePermissions } from '@/hooks/usePermissions'
import { PERMS } from '@/hooks/usePermissions'
import type { Customer } from '@/types'
import { formatDateTime, getErrorMessage } from '@/lib/utils'
import { formatNumber } from '@/lib/money'
import { t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'

export default function CustomersPage() {
  const qc = useQueryClient()
  const { user } = useAuthStore()
  const businessId = user?.business?.id ?? ''

  const { can, roleCode } = usePermissions()
  // Tanggal terdaftar hanya boleh diubah pemilik: member sering mendaftar
  // lebih dulu dan baru mulai berlatih belakangan.
  const isOwner = roleCode === 'OWNER'
  const [registeredCustomer, setRegisteredCustomer] = useState<Customer | null>(null)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editCustomer, setEditCustomer] = useState<Customer | null>(null)
  const [loyaltyCustomer, setLoyaltyCustomer] = useState<Customer | null>(null)
  const [balanceCustomer, setBalanceCustomer] = useState<Customer | null>(null)
  // Saldo paket: sesi untuk salon/jasa, jam untuk rental — sama dengan aplikasi.
  const verticalCode = (user?.business?.business_vertical?.code ?? '').toUpperCase()
  const balanceKind: 'session' | 'time' | null = ['PADEL', 'MINI_SOCCER', 'FUTSAL', 'BADMINTON', 'BILIAR', 'RENTAL_PS', 'RENTAL_LAINNYA'].includes(verticalCode)
    ? 'time' : ['SALON', 'SERVICES_LAINNYA', 'LAUNDRY', 'BENGKEL'].includes(verticalCode) ? 'session' : null
  const [showCardPool, setShowCardPool] = useState(false)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['customers', businessId, { page, search }],
    queryFn: () => getCustomersByBusiness(businessId, { page, limit: 20, search: search || undefined }),
    enabled: !!businessId,
  })

  const customers = data?.data?.data ?? []
  const pagination = data?.data?.pagination

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteCustomer(id),
    onSuccess: () => { toast.success(t('customerDeleted')); qc.invalidateQueries({ queryKey: ['customers', businessId] }) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const openCreate = () => { setEditCustomer(null); setShowForm(true) }
  const openEdit = (c: Customer) => { setEditCustomer(c); setShowForm(true) }
  const closeForm = () => { setShowForm(false); setEditCustomer(null) }

  const handleDelete = async (c: Customer) => {
    if (!await confirmDialog(t('confirmDeleteNamed', { name: c.name }), { confirmLabel: t('actionDelete'), danger: true })) return
    deleteMut.mutate(c.id)
  }

  const columns = [
    {
      key: 'name',
      label: t('navCustomers'),
      render: (row: Customer) => (
        <div className="flex items-center gap-3">
          <CustomerAvatar name={row.name} url={row.photo_url} className="w-8 h-8 text-sm" />
          <p className="font-medium text-foreground">{row.name}</p>
          {row.is_member && <Badge variant="purple">{t('customerMember')}</Badge>}
        </div>
      ),
    },
    {
      key: 'phone',
      label: t('labelPhone'),
      render: (row: Customer) => (
        <span className="text-sm text-muted-foreground flex items-center gap-1">
          {row.phone ? <><Phone size={12} className="shrink-0" />{row.phone}</> : <span className="text-muted-foreground">—</span>}
        </span>
      ),
    },
    {
      key: 'email',
      label: t('labelEmail'),
      render: (row: Customer) => (
        <span className="text-sm text-muted-foreground flex items-center gap-1">
          {row.email ? <><Mail size={12} className="shrink-0" /><span>{row.email}</span></> : <span className="text-muted-foreground">—</span>}
        </span>
      ),
    },
    {
      key: 'address',
      label: t('labelAddress'),
      render: (row: Customer) => (
        <span className="text-sm text-muted-foreground flex items-center gap-1">
          {row.address ? <><MapPin size={12} className="shrink-0" />{row.address}</> : <span className="text-muted-foreground">—</span>}
        </span>
      ),
    },
    {
      key: 'notes',
      label: t('labelNote'),
      render: (row: Customer) => (
        <span className="text-sm text-muted-foreground flex items-center gap-1 max-w-[160px]">
          {row.notes
            ? <><StickyNote size={12} className="shrink-0 text-amber-400" /><span className="truncate">{row.notes}</span></>
            : <span className="text-muted-foreground">—</span>}
        </span>
      ),
    },
    {
      key: 'created_at',
      label: t('labelRegistered'),
      render: (row: Customer) => (
        <RegisteredAt customer={row} editable={isOwner} onEdit={setRegisteredCustomer} />
      ),
    },
    {
      key: 'points_balance',
      label: t('pointsTotal'),
      render: (row: Customer) => (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full">
          <Gift size={10} />
          {(formatNumber(row.points_balance ?? 0))}
        </span>
      ),
    },
    {
      key: 'actions',
      label: '',
      render: (row: Customer) => (
        <div className="flex items-center gap-1">
          {can(PERMS.CUSTOMER_LOYALTY) && (
            <button onClick={(e) => { e.stopPropagation(); setLoyaltyCustomer(row) }}
              title={t('customerManagePoints')}
              aria-label={t('customerManagePoints')}
              className="p-1.5 text-muted-foreground hover:text-teal-600 hover:bg-teal-50 rounded-lg transition">
              <Gift size={14} />
            </button>
          )}
          {balanceKind && can(PERMS.CUSTOMER_MANAGE) && (
            <button onClick={(e) => { e.stopPropagation(); setBalanceCustomer(row) }} title={t('pbOpen')} aria-label={t('pbOpen')}
              className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg transition">
              <Hourglass size={14} />
            </button>
          )}
          <EditButton onClick={() => openEdit(row)} />
          <DeleteButton onClick={() => handleDelete(row)} />
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('navCustomers')} subtitle={t('customerPageSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-3 sm:p-4 md:p-6">
        <div className="bg-card rounded-2xl border border-border">
          <div className="p-3 sm:px-5 sm:py-4 border-b border-border grid grid-cols-[1fr_auto] md:flex md:flex-wrap md:items-center gap-3">
            <div className="relative col-span-2 md:flex-1 md:max-w-xs">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder={t('customerSearch')}
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <p className="self-center text-sm text-muted-foreground md:ml-auto shrink-0">
              {t('totalColon')} <span className="font-semibold text-foreground">{pagination?.total ?? 0}</span>
            </p>
            <button onClick={() => setShowCardPool(true)} className="flex items-center justify-center gap-2 px-3.5 py-2 border border-border bg-card text-foreground text-sm font-semibold rounded-xl hover:bg-muted transition shrink-0">
              <CreditCard size={14} /> {t('mcpButton')}
            </button>
            <button onClick={openCreate} className="col-span-2 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition shrink-0">
              <Plus size={14} /> {t('customerAdd')}
            </button>
          </div>
          <div className="hidden md:block">
            <DataTable serverPaginated columns={columns as never[]} data={customers as never[]} loading={isLoading} error={error} onRetry={refetch} emptyMessage={t('customerEmpty')} />
          </div>

          <div className="md:hidden divide-y divide-border">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="p-4 space-y-3 animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-muted" />
                    <div className="space-y-2 flex-1">
                      <div className="h-4 w-2/5 rounded bg-muted" />
                      <div className="h-3 w-3/5 rounded bg-muted" />
                    </div>
                  </div>
                </div>
              ))
            ) : customers.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-muted-foreground">{t('customerEmpty')}</div>
            ) : (
              customers.map((customer) => (
                <article key={customer.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <CustomerAvatar name={customer.name} url={customer.photo_url} className="w-10 h-10 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="font-semibold text-foreground truncate flex items-center gap-2">
                            <span className="truncate">{customer.name}</span>
                            {customer.is_member && <Badge variant="purple">{t('customerMember')}</Badge>}
                          </h2>
                          <p className="mt-1 text-sm text-muted-foreground flex items-center gap-1.5">
                            <Phone size={13} className="shrink-0" />
                            <span className="truncate">{customer.phone || '—'}</span>
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 bg-teal-50 px-2 py-1 rounded-full shrink-0">
                          <Gift size={11} />
                          {formatNumber(customer.points_balance ?? 0)}
                        </span>
                      </div>

                      {(customer.email || customer.address || customer.notes) && (
                        <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                          {customer.email && <p className="flex items-center gap-1.5 min-w-0"><Mail size={12} className="shrink-0" /><span className="truncate">{customer.email}</span></p>}
                          {customer.address && <p className="flex items-start gap-1.5"><MapPin size={12} className="mt-0.5 shrink-0" /><span className="line-clamp-2">{customer.address}</span></p>}
                          {customer.notes && <p className="flex items-start gap-1.5"><StickyNote size={12} className="mt-0.5 shrink-0 text-amber-400" /><span className="line-clamp-2">{customer.notes}</span></p>}
                        </div>
                      )}

                      <div className="mt-3 pt-3 border-t border-border flex flex-wrap items-center justify-between gap-x-2">
                        <RegisteredAt customer={customer} editable={isOwner} onEdit={setRegisteredCustomer} small />
                        <div className="ml-auto flex items-center gap-1">
                          {can(PERMS.CUSTOMER_LOYALTY) && (
                            <button
                              onClick={() => setLoyaltyCustomer(customer)}
                              title={t('customerManagePoints')}
                              aria-label={t('customerManagePoints')}
                              className="p-2 text-muted-foreground hover:text-teal-600 hover:bg-teal-50 rounded-lg transition"
                            >
                              <Gift size={16} />
                            </button>
                          )}
                          <EditButton onClick={() => openEdit(customer)} />
                          <DeleteButton onClick={() => handleDelete(customer)} />
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
          <Pagination page={page} total={pagination?.total ?? 0} limit={20} onChange={setPage} />
        </div>
      </div>

      <CustomerFormModal
        customer={editCustomer}
        businessId={businessId}
        open={showForm}
        onClose={closeForm}
        onSuccess={closeForm}
      />

      {balanceCustomer && balanceKind && (
        <PackageBalancesModal kind={balanceKind} customerId={balanceCustomer.id} customerName={balanceCustomer.name}
          onClose={() => setBalanceCustomer(null)} />
      )}
      {loyaltyCustomer && (
        <CustomerLoyaltyModal
          customerId={loyaltyCustomer.id}
          customerName={loyaltyCustomer.name}
          onClose={() => setLoyaltyCustomer(null)}
        />
      )}

      <MemberCardPoolModal open={showCardPool} onClose={() => setShowCardPool(false)} />

      {registeredCustomer && (
        <RegisteredAtModal
          customer={registeredCustomer}
          onClose={() => setRegisteredCustomer(null)}
          onSaved={() => {
            setRegisteredCustomer(null)
            qc.invalidateQueries({ queryKey: ['customers', businessId] })
          }}
        />
      )}
    </div>
  )
}

/** Foto wajah pelanggan bila ada, selain itu inisial. */
function CustomerAvatar({ name, url, className = '' }: { name: string; url?: string | null; className?: string }) {
  if (url) {
    return <img src={url} alt="" loading="lazy" className={`${className} rounded-full object-cover bg-teal-50`} />
  }
  return (
    <div className={`${className} bg-teal-50 rounded-full flex items-center justify-center text-teal-600 font-semibold`}>
      {name[0]?.toUpperCase()}
    </div>
  )
}

/** Tanggal terdaftar; pemilik mendapat tombol ubah di sebelahnya. */
function RegisteredAt({ customer, editable, onEdit, small = false }: {
  customer: Customer
  editable: boolean
  onEdit: (c: Customer) => void
  small?: boolean
}) {
  return (
    <span className={`inline-flex items-center gap-1 ${small ? 'text-[11px]' : 'text-xs'} whitespace-nowrap text-muted-foreground`}>
      {formatDateTime(customer.created_at)}
      {editable && (
        <button
          onClick={(e) => { e.stopPropagation(); onEdit(customer) }}
          title={t('customerEditRegistered')}
          aria-label={t('customerEditRegistered')}
          className="p-1 text-muted-foreground hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-lg transition"
        >
          <CalendarClock size={13} />
        </button>
      )}
    </span>
  )
}

/** "YYYY-MM-DDTHH:mm" waktu lokal untuk input datetime-local. */
function toDatetimeLocal(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : new Date()
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function RegisteredAtModal({ customer, onClose, onSaved }: {
  customer: Customer
  onClose: () => void
  onSaved: () => void
}) {
  const fieldId = useId()
  const [value, setValue] = useState(() => toDatetimeLocal(customer.created_at))
  const mut = useMutation({
    // Input datetime-local dibaca sebagai waktu lokal browser, lalu dikirim
    // RFC3339 (UTC) — format yang diterima server Go.
    mutationFn: () => setCustomerRegisteredAt(customer.id, new Date(value).toISOString()),
    onSuccess: () => { toast.success(t('customerRegisteredSaved')); onSaved() },
    onError: (err) => toast.error(getErrorMessage(err)),
  })
  const valid = value !== '' && !isNaN(new Date(value).getTime())
  return (
    <Modal open onClose={onClose} title={t('customerEditRegistered')} size="sm">
      <form
        onSubmit={(e) => { e.preventDefault(); if (valid) mut.mutate() }}
        className="space-y-4"
      >
        <div>
          <label htmlFor={`${fieldId}-1`} className="block text-sm font-medium text-foreground mb-1">
            {customer.name} · {t('labelRegistered')}
          </label>
          <input id={`${fieldId}-1`}
            type="datetime-local"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full px-3 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-semibold border border-border rounded-xl hover:bg-muted transition">
            {t('actionCancel')}
          </button>
          <button type="submit" disabled={!valid || mut.isPending} className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 transition">
            {t('actionSave')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
