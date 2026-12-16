import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import Form from '@/components/ui/Form'
import { getSignupSettings, saveSignupSettings, type SignupSettings } from '@/api/gym'
import { t } from '@/lib/i18n'
import { getErrorMessage, toTitleCase } from '@/lib/utils'
import { inputCls, primaryBtn } from './gymShared'

/** Pengaturan Daftar Online — rekening transfer di halaman daftar dan coach
 *  yang bisa dipilih orang tua. Sama dengan layar di aplikasi kasir. */
export default function GymSignupSettingsPage() {
  const { data } = useQuery({ queryKey: ['gym-signup-settings'], queryFn: getSignupSettings })
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('gmSignupTitle')} subtitle={t('gmSignupHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        {data ? <SettingsForm data={data} /> : <p className="text-sm text-muted-foreground">{t('loading')}</p>}
      </div>
    </div>
  )
}

function SettingsForm({ data }: { data: SignupSettings }) {
  const qc = useQueryClient()
  const [bank, setBank] = useState({ bank_name: data.bank_name, account_number: data.account_number, account_holder: data.account_holder })
  const [hidden, setHidden] = useState<string[]>(() => data.coaches.filter(c => !c.visible).map(c => c.id))
  const save = useMutation({
    mutationFn: () => saveSignupSettings({ ...bank, hidden_coach_ids: hidden }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['gym-signup-settings'] }); toast.success(t('gmSignupSaved')) },
    onError: e => toast.error(getErrorMessage(e)),
  })
  const field = (key: keyof typeof bank, label: string) => (
    <label className="block text-xs font-semibold text-muted-foreground">{label}
      <input className={`${inputCls} mt-1`} value={bank[key]} onChange={e => setBank(b => ({ ...b, [key]: e.target.value }))} />
    </label>
  )
  return (
        <Form onSubmit={e => { e.preventDefault(); save.mutate() }} className="max-w-xl space-y-5">
          <section className="rounded-xl border border-border bg-card p-4 space-y-3">
            <p className="font-semibold">{t('gmSignupBank')}</p>
            {field('bank_name', t('gmBankName'))}
            {field('account_number', t('gmAccountNumber'))}
            {field('account_holder', t('gmAccountHolder'))}
          </section>
          <section className="rounded-xl border border-border bg-card p-4 space-y-2">
            <p className="font-semibold">{t('gmSignupCoaches')}</p>
            <p className="text-xs text-muted-foreground">{t('gmSignupCoachesHint')}</p>
            {data.coaches.length === 0 && <p className="text-sm text-muted-foreground">{t('gmNoCoaches')}</p>}
            {data.coaches.map(c => (
              <label key={c.id} className="flex items-center gap-2 text-sm" data-signup-coach={c.id}>
                <input type="checkbox" checked={!hidden.includes(c.id)}
                  onChange={e => setHidden(h => e.target.checked ? h.filter(x => x !== c.id) : [...h, c.id])} />
                {c.photo_url
                  ? <img src={c.photo_url} alt="" loading="lazy" className="size-8 rounded-md object-cover bg-muted" />
                  : <span aria-hidden className="size-8 rounded-md bg-muted" />}
                {toTitleCase(c.name)}
              </label>
            ))}
          </section>
          <button type="submit" className={primaryBtn} disabled={save.isPending}>{t('actionSave')}</button>
        </Form>
  )
}
