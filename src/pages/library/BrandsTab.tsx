import Form from '@/components/ui/Form'
import { useState, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Tag } from '@/components/icons/loka'
import EmptyState from '@/components/ui/EmptyState'
import { EditButton, DeleteButton } from '@/components/ui/RowActions'
import toast from 'react-hot-toast'
import { DataTable } from '@/components/ui/Table'
import Pagination from '@/components/ui/Pagination'
import Modal from '@/components/ui/Modal'
import { getBrands, createBrand, updateBrand, deleteBrand } from '@/api/library'
import type { Brand } from '@/types'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { showLibrarySearch } from '@/lib/libraryList'
import { LibrarySearchInput, ProductUsage } from './LibraryListParts'

export default function BrandsTab() {
  const fieldId = useId()
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [modal, setModal] = useState(false)
  // Barisnya, bukan id saja: dialog hapus perlu jumlah produk pemakainya.
  const [deleteTarget, setDeleteTarget] = useState<Brand | null>(null)
  const [editing, setEditing] = useState<Brand | null>(null)
  const [name, setName] = useState('')
  const [search, setSearch] = useState('')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['brands', { page, limit: 10, search }],
    queryFn: () => getBrands({ page, limit: 10, search: search || undefined }),
  })

  const items = data?.data?.data ?? []
  const pagination = data?.data?.pagination

  const createMut = useMutation({
    mutationFn: () => createBrand({ name: name.trim() }),
    onSuccess: () => { toast.success(t('brandCreated')); qc.invalidateQueries({ queryKey: ['brands'] }); qc.invalidateQueries({ queryKey: ['brands-selector'] }); setModal(false) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const updateMut = useMutation({
    mutationFn: () => updateBrand(editing!.id, { name: name.trim() }),
    onSuccess: () => { toast.success(t('brandUpdated')); qc.invalidateQueries({ queryKey: ['brands'] }); qc.invalidateQueries({ queryKey: ['brands-selector'] }); setModal(false) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteBrand(id),
    onSuccess: () => { toast.success(t('brandDeleted')); qc.invalidateQueries({ queryKey: ['brands'] }); qc.invalidateQueries({ queryKey: ['brands-selector'] }); setDeleteTarget(null) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const openCreate = () => { setEditing(null); setName(''); setModal(true) }
  const openEdit = (row: Brand) => { setEditing(row); setName(row.name); setModal(true) }

  const columns = [
    { key: 'name', label: t('brandName'), render: (row: Brand) => <span className="font-semibold text-foreground">{row.name}</span> },
    { key: 'usage', label: t('libUsageColumn'), render: (row: Brand) => <ProductUsage count={row.product_count} /> },
    {
      key: 'actions', label: '',
      render: (row: Brand) => (
        <div className="flex gap-1 justify-end">
          <EditButton onClick={() => openEdit(row)} />
          <DeleteButton onClick={() => setDeleteTarget(row)} />
        </div>
      ),
    },
  ]

  return (
    <>
      <div className="bg-card rounded-2xl border border-border">
        <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
          {showLibrarySearch(pagination?.total ?? 0, search) && (
            <LibrarySearchInput value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder={t('libSearchBrand')} />
          )}
          <span className="text-sm text-muted-foreground mr-auto">{t('brandCountLabel', { count: pagination?.total ?? 0 })}</span>
          <button onClick={openCreate} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition">
            <Plus size={15} /> {t('actionAdd')}
          </button>
        </div>
        <DataTable serverPaginated columns={columns as never[]} data={items as never[]} loading={isLoading} error={error} onRetry={refetch}
          emptyMessage={t('libNoMatch', { query: search })}
          emptySlot={search ? undefined : <EmptyState icon={<Tag size={24} />} title={t('brandEmptyTitle')} description={t('brandEmptyBody')} action={{ label: t('brandAdd'), icon: <Plus size={14} />, onClick: openCreate }} />} />
        <Pagination page={page} total={pagination?.total ?? 0} limit={10} onChange={setPage} />
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? t('brandEdit') : t('brandAdd')} size="sm">
        <Form onSubmit={(e) => { e.preventDefault(); if (editing) updateMut.mutate(); else createMut.mutate() }} className="space-y-4">
          <div>
            <label htmlFor={`${fieldId}-1`} className="block text-sm font-medium text-foreground mb-1">{t('brandName')}</label>
            <input id={`${fieldId}-1`} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('brandExample')} required className="w-full px-3 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={() => setModal(false)} className="flex-1 py-2.5 border border-border text-muted-foreground text-sm rounded-xl hover:bg-muted">{t('actionCancel')}</button>
            <button type="submit" disabled={createMut.isPending || updateMut.isPending} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl disabled:opacity-60">
              {createMut.isPending || updateMut.isPending ? t('saving') : t('actionSave')}
            </button>
          </div>
        </Form>
      </Modal>

      <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title={t('brandDelete')} size="sm">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{t('brandDeleteConfirm')}</p>
          {/* Hanya bila memang dipakai — lihat peringatan di UnitsTab. */}
          {(deleteTarget?.product_count ?? 0) > 0 && (
            <p className="text-sm text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl px-3 py-2.5">
              {t('brandDeleteProductWarning', { count: deleteTarget!.product_count! })}
            </p>
          )}
          <div className="flex gap-3">
            <button onClick={() => setDeleteTarget(null)} className="flex-1 py-2.5 border border-border text-muted-foreground text-sm rounded-xl hover:bg-muted">{t('actionCancel')}</button>
            <button onClick={() => deleteMut.mutate(deleteTarget!.id)} disabled={deleteMut.isPending} className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold rounded-xl disabled:opacity-60">
              {deleteMut.isPending ? 'Menghapus...' : t('actionDelete')}
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
