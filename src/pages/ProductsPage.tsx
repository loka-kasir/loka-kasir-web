import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useOutletStore } from '@/store/outletStore'
import { useAuthStore } from '@/store/authStore'
import { Box, Search, CheckCircle as CircleCheck, Block as CircleOff, Upload, Download, Plus, Barcode, Trash as Trash2, Books as Library } from '@/components/icons/loka'
import Switch from '@/components/ui/Switch'
import { ActionButton, EditButton, DeleteButton } from '@/components/ui/RowActions'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import EmptyState from '@/components/ui/EmptyState'
import Pagination from '@/components/ui/Pagination'
import Badge from '@/components/ui/Badge'
import BulkImportModal from '@/components/ui/BulkImportModal'
import CatalogPickerModal from '@/components/products/CatalogPickerModal'
import { useNavigate, useSearchParams } from 'react-router-dom'
import ExtrasTab from './library/ExtrasTab'
import ProductFormModal from '@/components/products/ProductFormModal'
import BarcodePrintModal from '@/components/products/BarcodePrintModal'
import {
  getProducts, setProductActive, setProductAvailable, deleteProduct, exportProductsCSV,
} from '@/api/products'
import { getCategories, getBrands, getUnits, getTaxes } from '@/api/library'
import { getMyOutlets } from '@/api/outlets'
import type { Product, Category, Brand, Unit, Tax, Outlet } from '@/types'
import { cn, formatCurrency, getErrorMessage } from '@/lib/utils'
import { pricePerWeightUnit, weightUnitLabel } from '@/lib/money'
import { csvFilename } from '@/lib/exportUtils'
import { usePermissions, PERMS } from '@/hooks/usePermissions'
import { t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'

export default function ProductsPage() {
  const navigate = useNavigate()
  const [showTools, setShowTools] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('tab') === 'extras' ? 'extras' : 'products'
  const setTab = (next: 'products' | 'extras') =>
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev)
      if (next === 'products') params.delete('tab')
      else params.set('tab', next)
      return params
    }, { replace: true })
  // Halaman ini terbuka untuk siapa pun yang boleh MELIHAT katalog, termasuk
  // peran yang hanya mencatat barang masuk. Tombol yang servernya pasti tolak
  // disembunyikan di sini: peran tanpa `inventory.edit` selama ini tetap
  // melihat Tambah, Edit, dan Hapus, mengisi seluruh formulirnya, lalu baru
  // ditolak saat menekan Simpan — kerja yang hilang tanpa satu pun tanda di
  // muka bahwa ia memang tidak berhak.
  const { can } = usePermissions()
  const canEdit = can(PERMS.INVENTORY_EDIT)

  const qc = useQueryClient()
  const { selected: activeOutlet } = useOutletStore()
  const user = useAuthStore(s => s.user)
  const businessId = user?.business?.id ?? ''

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [showCatalog, setShowCatalog] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editProduct, setEditProduct] = useState<Product | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showBarcodeModal, setShowBarcodeModal] = useState(false)

  // Unduhan dijalankan lewat XHR, bukan <a href> langsung, karena endpoint-nya
  // butuh header Authorization — navigasi peramban biasa tidak membawanya dan
  // hanya menghasilkan berkas berisi pesan 401.
  const handleExport = async () => {
    setExporting(true)
    try {
      const res = await exportProductsCSV(activeOutlet?.id)
      const blob = new Blob([res.data as BlobPart], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = csvFilename('produk')
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(getErrorMessage(err) || t('productExportFailed'))
    } finally {
      setExporting(false)
    }
  }

  // ── Data queries ──────────────────────────────────────────────────────────
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['products', activeOutlet?.id ?? null, { page, limit: 10, search }],
    queryFn: () => getProducts({ page, limit: 10, search: search || undefined }),
  })

  // Data referensi untuk selector form. Limit dinaikkan + diurut nama agar daftar
  // tidak terpotong diam-diam pada bisnis besar (selector kini searchable).
  const { data: categoriesData } = useQuery({
    queryKey: ['categories-selector'],
    queryFn: () => getCategories({ limit: 500, page: 1, sort_by: 'name', order_by: 'asc' }),
    staleTime: 60_000,
  })
  const { data: brandsData } = useQuery({
    queryKey: ['brands-selector'],
    queryFn: () => getBrands({ limit: 500, page: 1, sort_by: 'name', order_by: 'asc' }),
    staleTime: 60_000,
  })
  const { data: unitsData } = useQuery({
    queryKey: ['units-selector'],
    queryFn: () => getUnits({ limit: 500, page: 1, sort_by: 'name', order_by: 'asc' }),
    staleTime: 60_000,
  })
  const { data: taxesData } = useQuery({
    queryKey: ['taxes-selector'],
    queryFn: () => getTaxes({ limit: 500, page: 1, sort_by: 'name', order_by: 'asc' }),
    staleTime: 60_000,
  })
  const { data: outletsData } = useQuery({
    queryKey: ['my-outlets'],
    queryFn: () => getMyOutlets(),
    staleTime: 60_000,
    enabled: !!businessId,
  })

  const categories: Category[] = categoriesData?.data?.data ?? []
  const brands: Brand[]         = brandsData?.data?.data ?? []
  const units: Unit[]           = unitsData?.data?.data ?? []
  const taxes: Tax[]            = taxesData?.data?.data ?? []
  const outlets: Outlet[]       = outletsData?.data?.data ?? []

  // ── Mutations ─────────────────────────────────────────────────────────────
  const activeMut = useMutation({
    mutationFn: ({ id, val }: { id: string; val: boolean }) => setProductActive(id, val),
    onSuccess: () => { toast.success(t('productStatusUpdated')); qc.invalidateQueries({ queryKey: ['products'] }) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const availMut = useMutation({
    mutationFn: ({ id, val }: { id: string; val: boolean }) => setProductAvailable(id, val),
    onSuccess: () => { toast.success(t('productAvailabilityUpdated')); qc.invalidateQueries({ queryKey: ['products'] }) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteProduct(id),
    onSuccess: () => { toast.success(t('productDeleted')); qc.invalidateQueries({ queryKey: ['products'] }) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const handleDelete = async (p: Product) => {
    if (!await confirmDialog(t('confirmDeleteNamed', { name: p.name }), { confirmLabel: t('actionDelete'), danger: true })) return
    deleteMut.mutate(p.id)
  }

  // ── Aksi massal (bulk) ─────────────────────────────────────────────────────
  const bulkActiveMut = useMutation({
    mutationFn: async ({ ids, val }: { ids: string[]; val: boolean }) => {
      await Promise.all(ids.map((id) => setProductActive(id, val)))
    },
    onSuccess: (_d, vars) => {
      toast.success(t(vars.val ? 'bulkProductsActivated' : 'bulkProductsDeactivated', { count: vars.ids.length }))
      qc.invalidateQueries({ queryKey: ['products'] })
      setSelectedIds(new Set())
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const bulkDeleteMut = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) => deleteProduct(id)))
    },
    onSuccess: (_d, ids) => {
      toast.success(t('bulkProductsDeleted', { count: ids.length }))
      qc.invalidateQueries({ queryKey: ['products'] })
      setSelectedIds(new Set())
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const bulkBusy = bulkActiveMut.isPending || bulkDeleteMut.isPending

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds)
    if (ids.length === 0) return
    if (!await confirmDialog(t('productBulkDeleteConfirm', { count: ids.length }), { confirmLabel: t('actionDelete'), danger: true })) return
    bulkDeleteMut.mutate(ids)
  }

  const products    = data?.data?.data ?? []
  const pagination  = data?.data?.pagination

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) { next.delete(id) } else { next.add(id) }
      return next
    })
  }

  // "Semua terpilih" dinilai dari baris yang tampil di halaman ini saja:
  // pilihan dari halaman lain ikut terhitung di selectedIds, dan membandingkan
  // ukurannya membuat kotak "pilih semua" tercentang di halaman yang belum
  // dipilih satu pun — lalu menekannya justru menghapus semua pilihan.
  const allVisibleSelected = products.length > 0 && products.every((p: Product) => selectedIds.has(p.id))

  const toggleSelectAll = () => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      for (const p of products as Product[]) {
        if (allVisibleSelected) next.delete(p.id)
        else next.add(p.id)
      }
      return next
    })
  }

  const selectedProducts = products.filter((p: Product) => selectedIds.has(p.id))

  const columns = [
    {
      key: 'select',
      label: (
        <input
          type="checkbox"
          aria-label={t('tableSelectAll')}
          checked={allVisibleSelected}
          onChange={toggleSelectAll}
          className="rounded"
        />
      ),
      render: (row: Product) => (
        <input
          type="checkbox"
          aria-label={`${t('tableSelectRow')}: ${row.name}`}
          checked={selectedIds.has(row.id)}
          onChange={(e) => { e.stopPropagation(); toggleSelect(row.id) }}
          onClick={(e) => e.stopPropagation()}
          className="rounded"
        />
      ),
    },
    {
      key: 'name',
      label: t('labelProduct'),
      render: (row: Product) => (
        <div className="flex min-w-0 items-center gap-3">
          {row.image ? (
            <img src={row.image} className="w-8 h-8 shrink-0 rounded-lg object-cover" alt="" />
          ) : (
            <div className="w-8 h-8 shrink-0 bg-muted rounded-lg flex items-center justify-center">
              <Box size={14} className="text-muted-foreground" />
            </div>
          )}
          <div className="min-w-0">
            <p className="font-medium text-foreground capitalize">{row.name}</p>
            <p className="text-xs text-muted-foreground">
              {row.sku} {row.is_consignment && <Badge variant="yellow">Titipan</Badge>}
              {(row.modifier_groups?.length ?? 0) > 0 && (
                <Badge variant="blue" title={row.modifier_groups!.map(g => g.name).join(', ')}>
                  {t('productExtrasBadge', { count: row.modifier_groups!.length })}
                </Badge>
              )}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'sell_price',
      label: t('labelPrice'),
      render: (row: Product) => (
        <span className="font-semibold text-foreground">
          {row.has_variant
            ? t('labelVariant')
            : row.price_from_extras
              ? t('productPriceFromExtras')
              : row.is_open_price
                ? t('productOpenPrice')
                : row.is_weight_based
              // Server menyimpan per kg; tampilkan per satuan jual produknya.
              ? `${formatCurrency(pricePerWeightUnit(row.sell_price ?? 0, row.weight_unit))}/${weightUnitLabel(row.weight_unit, row.unit?.name)}`
              : formatCurrency(row.sell_price ?? 0)}
        </span>
      ),
    },
    {
      key: 'category',
      label: t('labelCategory'),
      render: (row: Product) => (
        <span className="text-sm text-muted-foreground capitalize">{row.category?.name || '-'}</span>
      ),
    },
    {
      key: 'is_active',
      label: t('statusActive'),
      render: (row: Product) => (
        <Switch size="sm" checked={!!row.is_active} label={t('statusActive')}
          onChange={(val) => activeMut.mutate({ id: row.id, val })} />
      ),
    },
    {
      key: 'is_available',
      label: t('labelAvailable'),
      render: (row: Product) => (
        <Switch size="sm" checked={!!row.is_available} label={t('labelAvailable')}
          onChange={(val) => availMut.mutate({ id: row.id, val })} />
      ),
    },
    {
      key: 'has_variant',
      label: t('menuVariant'),
      render: (row: Product) => (
        row.has_variant ? <Badge variant="purple">{t('labelYes')}</Badge> : <Badge variant="gray">{t('labelNo')}</Badge>
      ),
    },
    {
      key: 'actions',
      label: '',
      render: (row: Product) => (
        <div className="flex items-center gap-1">
          <ActionButton
            onClick={() => { setSelectedIds(new Set([row.id])); setShowBarcodeModal(true) }}
          >
            {t('labelBarcode')}
          </ActionButton>
          {canEdit && (
            <>
              {row.has_variant && (
                <ActionButton onClick={() => navigate(`/products/${row.id}/variants`)}>
                  {t('variantManageAction')}
                </ActionButton>
              )}
              <EditButton onClick={() => { setEditProduct(row); setShowForm(true) }} />
              <DeleteButton onClick={() => handleDelete(row)} />
            </>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('navProducts')} subtitle={t('productPageSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        {/* Produk · Ekstra — grup ekstra dikelola di sebelah produknya, sama
            seperti di aplikasi kasir. Tab tersimpan di URL supaya bisa
            dibagikan dan bertahan saat dimuat ulang. */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-muted/60 rounded-lg mb-4 w-full sm:w-fit">
          {(['products', 'extras'] as const).map((key) => (
            <button
              key={key}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                'px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                tab === key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {key === 'products' ? t('navProducts') : t('tabExtras')}
            </button>
          ))}
        </div>
        {tab === 'extras' ? <ExtrasTab /> : (
        <div className="bg-card rounded-2xl border border-border">
          <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:max-w-xs">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder={t('productSearch')}
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="w-full sm:w-auto sm:ml-auto grid grid-cols-[minmax(0,1fr)_auto] sm:flex sm:flex-wrap items-center gap-2 sm:gap-3">
              <p className="order-2 col-span-2 sm:order-none text-xs text-muted-foreground shrink-0">
                {t('totalColon')} <span className="font-semibold text-foreground">{pagination?.total ?? 0}</span>
              </p>
              <button type="button" className="order-1 sm:hidden flex items-center justify-center rounded-lg border border-border px-3 min-h-11 text-sm font-medium" aria-expanded={showTools} aria-controls="product-tools" onClick={() => setShowTools(value => !value)}>{t('productMoreActions')}</button>
              {canEdit && selectedIds.size > 0 && (
                <div className="order-3 col-span-2 sm:order-none flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/40 px-2 py-1.5">
                  <span className="px-1 text-sm font-semibold text-foreground">
                    {t('selectedCount', { count: selectedIds.size })}
                  </span>
                  <button
                    onClick={() => bulkActiveMut.mutate({ ids: Array.from(selectedIds), val: true })}
                    disabled={bulkBusy}
                    className="flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-green-700 disabled:opacity-50"
                  >
                    <CircleCheck size={14} />
                    {t('actionActivate')}
                  </button>
                  <button
                    onClick={() => bulkActiveMut.mutate({ ids: Array.from(selectedIds), val: false })}
                    disabled={bulkBusy}
                    className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground transition hover:bg-muted disabled:opacity-50"
                  >
                    <CircleOff size={14} />
                    {t('actionDeactivate')}
                  </button>
                  <button
                    onClick={() => setShowBarcodeModal(true)}
                    disabled={bulkBusy}
                    className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                  >
                    <Barcode size={14} />
                    {t('labelBarcode')}
                  </button>
                  <button
                    onClick={handleBulkDelete}
                    disabled={bulkBusy}
                    className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                  >
                    <Trash2 size={14} />
                    {t('actionDelete')}
                  </button>
                  <button
                    onClick={() => setSelectedIds(new Set())}
                    disabled={bulkBusy}
                    className="rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground disabled:opacity-50"
                  >
                    {t('actionCancel')}
                  </button>
                </div>
              )}
              <div id="product-tools" className={`${showTools ? 'flex' : 'hidden'} order-3 col-span-2 sm:order-none sm:contents flex-wrap gap-2`}>
              {canEdit && (
              <button
                onClick={() => setShowCatalog(true)}
                className="flex items-center gap-2 px-4 py-2 border border-border text-muted-foreground text-sm font-semibold rounded-xl hover:bg-muted transition shrink-0"
              >
                <Library size={14} />
                {t('catalogOpen')}
              </button>
              )}
              {canEdit && (
              <button
                onClick={() => setShowImport(true)}
                className="flex items-center gap-2 px-4 py-2 border border-border text-muted-foreground text-sm font-semibold rounded-xl hover:bg-muted transition shrink-0"
              >
                <Upload size={14} />
                {t('importFromCsv')}
              </button>
              )}
              <button
                onClick={handleExport}
                disabled={exporting}
                className="flex items-center gap-2 px-4 py-2 border border-border text-muted-foreground text-sm font-semibold rounded-xl hover:bg-muted transition shrink-0 disabled:opacity-50"
              >
                <Download size={14} />
                {exporting ? t('productExporting') : t('productExportCsv')}
              </button>
              </div>
              {canEdit && (
                <button
                  onClick={() => { setEditProduct(null); setShowForm(true) }}
                  className="order-0 sm:order-last flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 transition shrink-0"
                >
                  <Plus size={14} />
                  {t('productAdd')}
                </button>
              )}
            </div>
          </div>
          <DataTable serverPaginated
            columns={columns}
            data={products}
            loading={isLoading} error={error} onRetry={refetch}
            emptySlot={
              <EmptyState
                title={t('productEmpty')}
                description={t('productEmptyDesc')}
                action={canEdit ? { label: t('productAdd'), icon: <Plus size={14} />, onClick: () => { setEditProduct(null); setShowForm(true) } } : undefined}
                hint={t('productEmptyHint')}
              />
            }
          />
          <Pagination page={page} total={pagination?.total ?? 0} limit={10} onChange={setPage} />
        </div>
        )}
      </div>

      <ProductFormModal
        open={showForm}
        onClose={() => { setShowForm(false); setEditProduct(null) }}
        onSuccess={() => qc.invalidateQueries({ queryKey: ['products'] })}
        editProduct={editProduct}
        businessId={businessId}
        categories={categories}
        brands={brands}
        units={units}
        taxes={taxes}
        outlets={outlets}
      />

      {showImport && (
        <BulkImportModal
          onClose={() => setShowImport(false)}
          onSuccess={() => {
            qc.invalidateQueries({ queryKey: ['products'] })
            toast.success(t('productImported'))
          }}
        />
      )}

      {showCatalog && (
        <CatalogPickerModal
          onClose={() => setShowCatalog(false)}
          onSuccess={(added) => {
            qc.invalidateQueries({ queryKey: ['products'] })
            toast.success(t('catalogAdded', { count: added }))
          }}
        />
      )}

      {showBarcodeModal && selectedProducts.length > 0 && (
        <BarcodePrintModal
          products={selectedProducts}
          onClose={() => { setShowBarcodeModal(false); setSelectedIds(new Set()) }}
        />
      )}
    </div>
  )
}
