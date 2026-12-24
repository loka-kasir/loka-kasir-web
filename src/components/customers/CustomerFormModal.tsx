import Form from '@/components/ui/Form'
import { useState, useEffect, useId } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Modal from '@/components/ui/Modal'
import { createCustomer, updateCustomer } from '@/api/customers'
import type { Customer } from '@/types'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'

type FormState = {
  name: string; phone: string; email: string; address: string; notes: string; is_member: boolean
}

const emptyForm: FormState = { name: '', phone: '', email: '', address: '', notes: '', is_member: false }

interface Props {
  customer: Customer | null
  businessId: string
  open: boolean
  onClose: () => void
  onSuccess: () => void
}

export default function CustomerFormModal({ customer, businessId, open, onClose, onSuccess }: Props) {
  const fieldId = useId()
  const qc = useQueryClient()
  const baseForm: FormState = customer
    ? { name: customer.name, phone: customer.phone ?? '', email: customer.email ?? '', address: customer.address ?? '', notes: customer.notes ?? '', is_member: customer.is_member ?? false }
    : emptyForm

  const [form, setForm] = useState<FormState>(baseForm)

  useEffect(() => {
    if (!open) return
    setForm(baseForm) // eslint-disable-line react-hooks/set-state-in-effect
  }, [open, customer]) // eslint-disable-line react-hooks/exhaustive-deps

  const createMut = useMutation({
    mutationFn: () => createCustomer({
      business_id: businessId,
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      notes: form.notes.trim() || null,
      is_member: form.is_member,
    }),
    onSuccess: () => { toast.success(t('customerAdded')); qc.invalidateQueries({ queryKey: ['customers', businessId] }); onSuccess() },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const updateMut = useMutation({
    mutationFn: () => updateCustomer(customer!.id, {
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      notes: form.notes.trim() || null,
      is_member: form.is_member,
    }),
    onSuccess: () => { toast.success(t('customerUpdated')); qc.invalidateQueries({ queryKey: ['customers', businessId] }); onSuccess() },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const isPending = createMut.isPending || updateMut.isPending
  const phoneRequired = !customer || !!customer.phone?.trim()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) { toast.error(t('customerNameRequired')); return }
    // Wajib untuk pelanggan baru (nama bisa kembar; server menolak tanpa nomor)
    // dan untuk yang sudah punya nomor. Pelanggan lama tanpa nomor tetap boleh
    // diubah tanpa mengisinya.
    if (phoneRequired && !form.phone.trim()) { toast.error(t('customerPhoneRequired')); return }
    if (customer) updateMut.mutate(); else createMut.mutate()
  }

  return (
    <Modal open={open} onClose={onClose} title={customer ? t('customerEdit') : t('customerAdd')} size="sm">
      <Form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor={`${fieldId}-1`} className="block text-xs font-medium text-foreground mb-1">{t('labelName')} <span className="text-red-500 dark:text-red-400">*</span></label>
          <input id={`${fieldId}-1`} type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('customerNamePlaceholder')}
            className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${fieldId}-2`} className="block text-xs font-medium text-foreground mb-1">{t('labelPhone')}{phoneRequired && <> <span className="text-red-500 dark:text-red-400">*</span></>}</label>
            <input id={`${fieldId}-2`} type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder={t('phonePlaceholder')}
              className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label htmlFor={`${fieldId}-3`} className="block text-xs font-medium text-foreground mb-1">{t('labelEmail')}</label>
            <input id={`${fieldId}-3`} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={t('emailPlaceholder')}
              className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
        </div>
        <div>
          <label htmlFor={`${fieldId}-4`} className="block text-xs font-medium text-foreground mb-1">{t('labelAddress')}</label>
          <textarea id={`${fieldId}-4`} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} rows={2} placeholder={t('addressPlaceholder')}
            className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
        </div>
        <div>
          <label htmlFor={`${fieldId}-5`} className="block text-xs font-medium text-foreground mb-1">{t('labelNote')}</label>
          <textarea id={`${fieldId}-5`} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} placeholder={t('customerNotePlaceholder')}
            className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
        </div>
        <label className="flex items-start gap-3 cursor-pointer select-none rounded-xl border border-border px-3 py-2.5 hover:border-blue-400">
          <input type="checkbox" checked={form.is_member} onChange={(e) => setForm({ ...form, is_member: e.target.checked })}
            className="mt-0.5 h-4 w-4 accent-blue-600" />
          <span className="text-sm">
            <span className="block font-medium text-foreground">{t('customerMember')}</span>
            <span className="block text-xs text-muted-foreground">{t('customerMemberHint')}</span>
          </span>
        </label>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-border text-muted-foreground text-sm font-semibold rounded-xl hover:bg-muted transition">{t('actionCancel')}</button>
          <button type="submit" disabled={isPending} className="flex-1 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 disabled:opacity-60 transition">
            {isPending ? t('saving') : customer ? t('actionSave') : t('actionAdd')}
          </button>
        </div>
      </Form>
    </Modal>
  )
}
