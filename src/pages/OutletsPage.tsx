import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, Plus, Store, Phone, Pin as MapPin, Lock } from '@/components/icons/loka'
import { EditButton, DeleteButton } from '@/components/ui/RowActions'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import EmptyState from '@/components/ui/EmptyState'
import Pagination from '@/components/ui/Pagination'
import Badge from '@/components/ui/Badge'
import OutletFormModal from '@/components/outlets/OutletFormModal'
import OutletQuotaBanner from '@/components/outlets/OutletQuotaBanner'
import { getOutletsByBusiness, deleteOutlet } from '@/api/outlets'
import { useAuthStore } from '@/store/authStore'
import type { Outlet, OutletSubscriptionStatus } from '@/types'
import { getErrorMessage } from '@/lib/utils'
import { formatDate } from '@/lib/money'
import { t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'
import type { MessageKey } from '@/lib/messages'

// Peta ini menyimpan KUNCI, bukan teksnya: konstanta modul dievaluasi sekali
// saat berkas dimuat, jauh sebelum bahasa pengguna diketahui.
const subscriptionStatusLabel: Record<OutletSubscriptionStatus, MessageKey> = {
  active: 'statusActive', trial: 'statusActive', expired: 'statusExpired', inactive: 'statusInactiveShort',
}
const subscriptionStatusVariant: Record<OutletSubscriptionStatus, 'green' | 'yellow' | 'red' | 'gray'> = {
  active: 'green', trial: 'green', expired: 'red', inactive: 'gray',
}

// Masa gratis 14 hari boleh punya beberapa outlet (sinkron dengan
// TrialOutletLimit di loka-kasir-service).
const TRIAL_OUTLET_LIMIT = 5

function isOutletQuotaFull(membershipTier: string | undefined, outletCount: number): boolean {
  if (!membershipTier) return false
  if (membershipTier === 'trial') return outletCount >= TRIAL_OUTLET_LIMIT
  return false
}

export default function OutletsPage() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const businessId = user?.business?.id ?? ''
  const membershipTier = user?.business?.membership?.tier

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editOutlet, setEditOutlet] = useState<Outlet | null>(null)

  const { data: outletData, isLoading } = useQuery({
    queryKey: ['outlets', businessId, { page, limit: 10, search }],
    queryFn: () => getOutletsByBusiness(businessId, { page, limit: 10, search: search || undefined }),
    enabled: !!businessId,
  })
  const outlets = outletData?.data?.data ?? []
  const pagination = outletData?.data?.pagination
  const totalOutlets = pagination?.total ?? 0
  const quotaFull = isOutletQuotaFull(membershipTier, totalOutlets)

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteOutlet(id),
    onSuccess: () => { toast.success(t('outletDeleted')); qc.invalidateQueries({ queryKey: ['outlets', businessId] }); qc.invalidateQueries({ queryKey: ['outlets-selector'] }); qc.invalidateQueries({ queryKey: ['my-outlets'] }) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const openCreate = () => { setEditOutlet(null); setShowForm(true) }
  const openEdit = (outlet: Outlet) => { setEditOutlet(outlet); setShowForm(true) }
  const closeForm = () => { setShowForm(false); setEditOutlet(null) }

  const handleDelete = async (outlet: Outlet) => {
    if (!await confirmDialog(t('confirmDeleteNamed', { name: outlet.name }), { confirmLabel: t('actionDelete'), danger: true })) return
    deleteMut.mutate(outlet.id)
  }

  const columns = [
    {
      key: 'name',
      label: t('labelOutlet'),
      render: (row: Outlet) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
            <Store size={14} className="text-primary" />
          </div>
          <p className="font-medium text-foreground">{row.name}</p>
        </div>
      ),
    },
    {
      key: 'address',
      label: t('labelAddress'),
      render: (row: Outlet) => (
        <span className="text-sm text-muted-foreground flex items-center gap-1">
          {row.address ? <><MapPin size={12} className="shrink-0" />{row.address}</> : <span className="text-muted-foreground">—</span>}
        </span>
      ),
    },
    {
      key: 'phone',
      label: t('labelPhone'),
      render: (row: Outlet) => (
        <span className="text-sm text-muted-foreground flex items-center gap-1">
          {row.phone ? <><Phone size={12} className="shrink-0" />{row.phone}</> : <span className="text-muted-foreground">—</span>}
        </span>
      ),
    },
    {
      key: 'is_active',
      label: t('labelStatus'),
      render: (row: Outlet) => (
        <Badge variant={row.is_active ? 'green' : 'red'}>{row.is_active ? t('statusActive') : t('statusInactiveShort')}</Badge>
      ),
    },
    {
      key: 'subscription_status',
      label: t('labelSubscriptionShort'),
      render: (row: Outlet) => {
        const status = (row.subscription_status ?? 'inactive') as OutletSubscriptionStatus
        return (
          <div className="flex flex-col items-start gap-0.5">
            <Badge variant={subscriptionStatusVariant[status]}>{t(subscriptionStatusLabel[status])}</Badge>
            {row.subscription_end_date && (
              <span className="text-xs text-muted-foreground">
                s/d {formatDate(row.subscription_end_date)}
              </span>
            )}
          </div>
        )
      },
    },
    {
      key: 'actions',
      label: '',
      render: (row: Outlet) => (
        <div className="flex items-center gap-1">
          <EditButton onClick={() => { openEdit(row) }} />
          <DeleteButton onClick={() => { handleDelete(row) }} />
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('navOutlets')} subtitle={t('outletSubtitleBusiness', { business: user?.business?.business_name ?? t('outletOfYourBusiness') })} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">

        <OutletQuotaBanner membershipTier={membershipTier} totalOutlets={totalOutlets} />

        <div className="bg-card rounded-2xl border border-border">
          <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-auto sm:max-w-xs sm:flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder={t('outletSearch')}
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <p className="text-sm text-muted-foreground ml-auto shrink-0">{t('totalColon')} <span className="font-semibold text-foreground">{totalOutlets}</span></p>
            {quotaFull ? (
              <button onClick={() => navigate('/membership')} title={t('outletUpgradeToAdd')}
                className="flex items-center gap-2 px-4 py-2 bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 text-sm font-semibold rounded-xl hover:bg-amber-200 transition shrink-0 border border-amber-200 dark:border-amber-500/20">
                <Lock size={14} /> {t('outletAdd')}
              </button>
            ) : (
              <button onClick={openCreate} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition shrink-0">
                <Plus size={14} /> {t('outletAdd')}
              </button>
            )}
          </div>
          <DataTable serverPaginated
            columns={columns as never[]}
            data={outlets as never[]}
            loading={isLoading}
            emptySlot={
              <EmptyState
                title={t('outletEmpty')}
                description={t('outletEmptyDesc')}
                action={{ label: t('outletCreate'), icon: <Plus size={14} />, onClick: openCreate }}
              />
            }
          />
          <Pagination page={page} total={totalOutlets} limit={10} onChange={setPage} />
        </div>
      </div>

      <OutletFormModal
        outlet={editOutlet}
        businessId={businessId}
        open={showForm}
        onClose={closeForm}
        onSuccess={closeForm}
      />
    </div>
  )
}
