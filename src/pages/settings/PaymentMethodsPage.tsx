import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import Switch from '@/components/ui/Switch'
import Badge from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import QueryErrorState from '@/components/ui/QueryErrorState'
import { Button } from '@/components/ui/button'
import { EditButton, DeleteButton } from '@/components/ui/RowActions'
import {
  createPaymentMethod, deletePaymentMethod, getManagedPaymentMethods, updatePaymentMethod,
  type ManagedPaymentMethod,
} from '@/api/master'
import { PERMS, usePermissions } from '@/hooks/usePermissions'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'

/**
 * Metode Pembayaran — padanan layar Toko › Metode Pembayaran di aplikasi kasir.
 * Tunai, QRIS, dan Transfer selalu ada; pemilik menambah metode sendiri
 * (mis. Shopee, EDC) supaya uangnya terpisah di Tutup Kasir.
 */
export default function PaymentMethodsPage() {
  const qc = useQueryClient()
  const { can, roleCode } = usePermissions()
  // Server: tulis hanya untuk pemilik (AuthorizeOwner) dengan settings.edit.
  const canEdit = roleCode === 'OWNER' && can(PERMS.SETTINGS_EDIT)
  const [editing, setEditing] = useState<ManagedPaymentMethod | 'new' | null>(null)
  const [deleting, setDeleting] = useState<ManagedPaymentMethod | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['payment-methods-managed'],
    queryFn: getManagedPaymentMethods,
    select: r => r.data.data ?? [],
  })
  const builtIn = (data ?? []).filter(m => !m.is_custom)
  const custom = (data ?? []).filter(m => m.is_custom)
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['payment-methods-managed'] })
    void qc.invalidateQueries({ queryKey: ['payment-methods'] })
  }

  const toggle = useMutation({
    mutationFn: (m: ManagedPaymentMethod) => updatePaymentMethod(m.id, { is_active: !m.is_active }),
    onSuccess: () => { toast.success(t('cpmSaved')); refresh() },
    onError: e => toast.error(getErrorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (id: number) => deletePaymentMethod(id),
    onSuccess: () => { toast.success(t('cpmDeleted')); setDeleting(null); refresh() },
    onError: e => toast.error(getErrorMessage(e)),
  })

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('cpmTitle')} subtitle={t('cpmHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4 max-w-3xl">
        <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">{t('cpmBuiltInNote')}</p>
        {error ? <QueryErrorState error={error} onRetry={() => void refetch()} /> : (
          <div className="rounded-2xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
              <p className="text-sm font-semibold">{t('cpmSubtitle', { count: custom.length })}</p>
              {canEdit && <Button size="sm" className="shrink-0" onClick={() => setEditing('new')}><Plus size={14} /> {t('cpmAdd')}</Button>}
            </div>
            {isLoading ? <div className="m-4 h-24 animate-pulse rounded-xl bg-muted" /> : custom.length === 0 ? (
              <EmptyState title={t('cpmEmptyTitle')} description={t('cpmEmptyBody')} />
            ) : (
              <ul className="divide-y divide-border">
                {custom.map(m => (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-3" data-payment-method={m.code}>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{m.name}</p>
                      <p className="text-xs text-muted-foreground">{m.is_active ? t('statusActive') : t('cpmActiveHint')}</p>
                    </div>
                    {canEdit && <>
                      <Switch size="sm" checked={m.is_active} label={m.name} disabled={toggle.isPending} onChange={() => toggle.mutate(m)} />
                      <EditButton onClick={() => setEditing(m)} />
                      <DeleteButton onClick={() => setDeleting(m)} />
                    </>}
                  </li>
                ))}
              </ul>
            )}
            {builtIn.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-border p-4">
                {builtIn.map(m => <Badge key={m.id} variant="gray">{m.name}</Badge>)}
              </div>
            )}
          </div>
        )}
      </div>

      {editing && <MethodFormModal method={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh() }} />}
      <Modal open={!!deleting} onClose={() => setDeleting(null)} title={deleting?.name ?? ''} size="sm">
        <p className="text-sm text-muted-foreground">{t('cpmDeleteBody')}</p>
        <div className="mt-4 flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => setDeleting(null)}>{t('actionCancel')}</Button>
          <Button variant="destructive" className="flex-1" disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>{t('actionDelete')}</Button>
        </div>
      </Modal>
    </div>
  )
}

function MethodFormModal({ method, onClose, onSaved }: { method: ManagedPaymentMethod | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(method?.name ?? '')
  const [active, setActive] = useState(method?.is_active ?? true)
  const [touched, setTouched] = useState(false)
  const save = useMutation({
    mutationFn: () => method
      ? updatePaymentMethod(method.id, { name: name.trim(), is_active: active })
      : createPaymentMethod({ name: name.trim(), is_active: active }),
    onSuccess: () => { toast.success(t('cpmSaved')); onSaved() },
    onError: e => toast.error(getErrorMessage(e)),
  })
  const invalid = name.trim() === ''
  return (
    <Modal open onClose={onClose} title={method ? t('cpmEdit') : t('cpmAdd')} size="sm">
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); setTouched(true); if (!invalid) save.mutate() }}>
        <label className="block text-xs font-semibold text-muted-foreground">{t('cpmName')}
          <input autoFocus value={name} maxLength={50} placeholder={t('cpmNameHint')} onChange={e => setName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
        </label>
        {touched && invalid && <p className="text-xs text-destructive">{t('cpmNameRequired')}</p>}
        <div className="flex items-center justify-between gap-3">
          <div><p className="text-sm font-medium">{t('statusActive')}</p><p className="text-xs text-muted-foreground">{t('cpmActiveHint')}</p></div>
          <Switch checked={active} onChange={setActive} label={t('statusActive')} />
        </div>
        <Button type="submit" className="w-full" disabled={save.isPending}>{t('actionSave')}</Button>
      </form>
    </Modal>
  )
}
