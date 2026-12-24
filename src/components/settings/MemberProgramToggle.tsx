import { useState } from 'react'
import toast from 'react-hot-toast'
import { Users } from '@/components/icons/loka'
import { updateMemberProgramSetting } from '@/api/business'
import { useAuthStore } from '@/store/authStore'
import { getErrorMessage } from '@/lib/utils'
import { canEnableMemberProgram } from '@/lib/memberProgram'
import { t } from '@/lib/i18n'

/**
 * Saklar "Member & Latihan" seluruh usaha: paket member, absensi, jadwal
 * latihan, dan coach di tempat biliar & lapangan. Hanya pemilik, dan hanya
 * jenis usaha yang boleh menyalakannya — gym & renang selalu punya menunya.
 */
export default function MemberProgramToggle() {
  const user = useAuthStore((s) => s.user)
  const token = useAuthStore((s) => s.token)
  const setAuth = useAuthStore((s) => s.setAuth)
  const [saving, setSaving] = useState(false)

  if (!user || user.role?.code !== 'OWNER' || !canEnableMemberProgram(user.business)) return null
  const enabled = user.business?.member_program_enabled === true

  const toggle = async () => {
    if (!token || saving) return
    const next = !enabled
    setSaving(true)
    try {
      const res = await updateMemberProgramSetting(next)
      const saved = res.data.data?.member_program_enabled ?? next
      // Hanya kolom yang endpoint ini ubah yang disalin — lihat CurrencyMenu.
      setAuth({ ...user, business: { ...user.business, member_program_enabled: saved } }, token)
      toast.success(saved ? t('mprogOn') : t('mprogOff'))
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-start gap-3">
      <Users size={18} className="mt-0.5 shrink-0 text-muted-foreground" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground">{t('mprogTitle')}</p>
        <p className="text-xs text-muted-foreground mt-1 leading-snug">{enabled ? t('mprogHintOn') : t('mprogHintOff')}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={t('mprogTitle')}
        disabled={saving}
        onClick={toggle}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-60 ${enabled ? 'bg-primary' : 'bg-muted-foreground/70'}`}
      >
        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
      </button>
    </div>
  )
}
