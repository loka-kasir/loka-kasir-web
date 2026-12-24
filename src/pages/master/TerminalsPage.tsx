import Form from '@/components/ui/Form'
import { useState, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, Plus, Monitor, Store as GitBranch } from '@/components/icons/loka'
import { EditButton, DeleteButton } from '@/components/ui/RowActions'
import EmptyState from '@/components/ui/EmptyState'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import Pagination from '@/components/ui/Pagination'
import Badge from '@/components/ui/Badge'
import Modal from '@/components/ui/Modal'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { getTerminalsByBusiness, createTerminal, updateTerminal, deleteTerminal } from '@/api/terminals'
import { getOutletsByBusiness } from '@/api/outlets'
import { useAuthStore } from '@/store/authStore'
import type { Terminal, Outlet } from '@/types'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'

type FormState = {
  name: string
  location: string
  outlet_id: string
  is_active: boolean
}

const emptyForm: FormState = { name: '', location: '', outlet_id: '', is_active: true }

export default function TerminalsPage() {
  const fieldId = useId()
  const qc = useQueryClient()
  const { user } = useAuthStore()
  const businessId = user?.business?.id ?? ''

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editTerminal, setEditTerminal] = useState<Terminal | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['terminals', businessId, { page, search }],
    queryFn: () => getTerminalsByBusiness(businessId, { page, limit: 20, search: search || undefined }),
    enabled: !!businessId,
  })

  const { data: outletsData } = useQuery({
    queryKey: ['outlets-selector', businessId],
    queryFn: () => getOutletsByBusiness(businessId, { limit: 50, page: 1 }),
    enabled: !!businessId,
    staleTime: 60_000,
  })

  const terminals = data?.data?.data ?? []
  const pagination = data?.data?.pagination
  const outlets: Outlet[] = outletsData?.data?.data ?? []

  const createMut = useMutation({
    mutationFn: () => createTerminal({
      business_id: businessId,
      name: form.name.trim(),
      location: form.location.trim() || null,
      outlet_id: form.outlet_id || null,
      is_active: form.is_active,
    }),
    onSuccess: () => {
      toast.success(t('terminalAdded'))
      qc.invalidateQueries({ queryKey: ['terminals', businessId] })
      closeForm()
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const updateMut = useMutation({
    mutationFn: () => updateTerminal(editTerminal!.id, {
      name: form.name.trim(),
      location: form.location.trim() || null,
      outlet_id: form.outlet_id || null,
      is_active: form.is_active,
    }),
    onSuccess: () => {
      toast.success(t('terminalUpdated'))
      qc.invalidateQueries({ queryKey: ['terminals', businessId] })
      closeForm()
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteTerminal(id),
    onSuccess: () => {
      toast.success(t('terminalDeleted'))
      qc.invalidateQueries({ queryKey: ['terminals', businessId] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const openCreate = () => { setEditTerminal(null); setForm(emptyForm); setShowForm(true) }

  const openEdit = (t: Terminal) => {
    setEditTerminal(t)
    setForm({ name: t.name, location: t.location ?? '', outlet_id: t.outlet_id ?? '', is_active: t.is_active })
    setShowForm(true)
  }

  const closeForm = () => { setShowForm(false); setEditTerminal(null); setForm(emptyForm) }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) { toast.error(t('terminalNameRequired')); return }
    if (editTerminal) updateMut.mutate(); else createMut.mutate()
  }

  const handleDelete = async (terminal: Terminal) => {
    if (!await confirmDialog(t('confirmDeleteNamed', { name: terminal.name }), { confirmLabel: t('actionDelete'), danger: true })) return
    deleteMut.mutate(terminal.id)
  }

  const columns = [
    {
      key: 'name',
      label: t('navTerminals'),
      render: (row: Terminal) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
            <Monitor size={14} className="text-primary" />
          </div>
          <div>
            <p className="font-medium text-foreground">{row.name}</p>
            {row.location && <p className="text-xs text-muted-foreground">{row.location}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'outlet',
      label: t('labelOutlet'),
      render: (row: Terminal) => {
        const outlet = row.outlet ?? outlets.find((item) => item.id === row.outlet_id)
        return <span className="text-sm text-muted-foreground flex items-center gap-1">
          {outlet ? <><GitBranch size={12} className="shrink-0" />{outlet.name}</> : <span className="text-muted-foreground">—</span>}
        </span>
      },
    },
    {
      key: 'is_active',
      label: t('labelStatus'),
      render: (row: Terminal) => (
        <Badge variant={row.is_active ? 'green' : 'red'}>
          {row.is_active ? t('statusActive') : t('statusInactiveShort')}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: '',
      render: (row: Terminal) => (
        <div className="flex items-center gap-1">
          <EditButton onClick={() => { openEdit(row) }} />
          <DeleteButton onClick={() => { handleDelete(row) }} />
        </div>
      ),
    },
  ]

  const isPending = createMut.isPending || updateMut.isPending

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('navTerminals')} subtitle={t('terminalPageSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        <div className="bg-card rounded-2xl border border-border">
          <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-auto sm:max-w-xs sm:flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder={t('terminalSearch')}
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <p className="text-sm text-muted-foreground ml-auto shrink-0">
              {t('totalColon')} <span className="font-semibold text-foreground">{pagination?.total ?? 0}</span>
            </p>
            <button
              onClick={openCreate}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition shrink-0"
            >
              <Plus size={14} />
              {t('terminalAdd')}
            </button>
          </div>
          <DataTable serverPaginated
            columns={columns as never[]}
            data={terminals as never[]}
            loading={isLoading} error={error} onRetry={refetch}
            emptySlot={
              <EmptyState
                title={t('terminalEmpty')}
                description={t('terminalEmptyDesc')}
                action={{ label: t('terminalAdd'), icon: <Plus size={14} />, onClick: openCreate }}
                hint={t('terminalEmptyHint')}
              />
            }
          />
          <Pagination page={page} total={pagination?.total ?? 0} limit={20} onChange={setPage} />
        </div>
      </div>

      <Modal open={showForm} onClose={closeForm} title={editTerminal ? t('terminalEdit') : t('terminalAddFull')} size="sm">
        <Form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor={`${fieldId}-1`} className="block text-xs font-medium text-foreground mb-1">{t('terminalName')} <span className="text-red-500 dark:text-red-400">*</span></label>
            <input id={`${fieldId}-1`}
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={t('terminalNameExample')}
              className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor={`${fieldId}-2`} className="block text-xs font-medium text-foreground mb-1">{t('labelLocation')}</label>
            <input id={`${fieldId}-2`}
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder={t('terminalLocationExample')}
              className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor={`${fieldId}-3`} className="block text-xs font-medium text-foreground mb-1">
              {t('labelOutlet')} <span className="text-muted-foreground font-normal">({t('labelOptional')})</span>
            </label>
            <SearchableSelect id={`${fieldId}-3`}
              value={form.outlet_id}
              onChange={(v) => setForm({ ...form, outlet_id: v })}
              options={[{ value: '', label: t('terminalNoOutlet') }, ...outlets.map(o => ({ value: o.id, label: o.name }))]}
              clearable={false}
              label={t('labelOutlet')}
              className="w-full"
            />
          </div>
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="is_active_terminal"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="rounded"
            />
            <label htmlFor="is_active_terminal" className="text-sm text-foreground">{t('terminalUsable')}</label>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={closeForm} className="flex-1 py-2.5 border border-border text-muted-foreground text-sm font-semibold rounded-xl hover:bg-muted transition">
              {t('actionCancel')}
            </button>
            <button type="submit" disabled={isPending} className="flex-1 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 disabled:opacity-60 transition">
              {isPending ? t('saving') : editTerminal ? t('actionSave') : t('terminalAdd')}
            </button>
          </div>
        </Form>
      </Modal>
    </div>
  )
}
