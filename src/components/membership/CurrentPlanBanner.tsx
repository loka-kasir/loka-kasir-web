import { Bolt as Zap, Crown, XCircle } from '@/components/icons/loka'
import { deriveStatus } from '@/store/subscriptionStore'
import { formatDeadline } from '@/lib/deadline'
import { cn } from '@/lib/utils'
import type { Membership } from '@/types'
import { t } from '@/lib/i18n'

interface CurrentPlanBannerProps {
  membership: Membership | null | undefined
}

/**
 * Status paket sebagai kartu tenang dengan warna token tema — bukan lagi blok
 * gradien biru-ungu/jingga dengan bayangan. Warnanya hanya di ikon dan baris
 * status, jadi tiga keadaan tetap mudah dibedakan tanpa berteriak.
 */
function Banner({ tone, icon, label, status, body }: {
  tone: 'primary' | 'warning' | 'destructive'
  icon: React.ReactNode
  label: string
  status: string
  body: string
}) {
  const tones = {
    primary: { box: 'border-border bg-card', icon: 'bg-primary-subtle text-primary', status: 'text-foreground' },
    warning: { box: 'border-warning/30 bg-warning-subtle', icon: 'bg-warning/15 text-warning', status: 'text-foreground' },
    destructive: { box: 'border-destructive/25 bg-destructive-subtle', icon: 'bg-destructive/15 text-destructive', status: 'text-destructive' },
  }[tone]
  return (
    <div className={cn('flex items-start gap-4 rounded-2xl border p-5', tones.box)}>
      <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', tones.icon)}>{icon}</div>
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <p className={cn('mt-0.5 text-xl font-semibold', tones.status)}>{status}</p>
        <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      </div>
    </div>
  )
}

export default function CurrentPlanBanner({ membership }: CurrentPlanBannerProps) {
  const status = deriveStatus(membership)
  const days   = membership?.days_remaining ?? membership?.days_left ?? 0

  if (status === 'TRIAL') {
    return (
      <Banner
        tone="warning"
        icon={<Zap size={20} />}
        label={t('planTrialBadge')}
        status={days > 0 ? t('planDaysRemaining', { days }) : t('planEndsToday')}
        body={`${membership?.end_date ? `${t('planEndsOn', { date: formatDeadline(membership.end_date) })} ` : ''}${t('planTrialBody')}`}
      />
    )
  }

  // Berdasarkan status, bukan tier mentah: Pro yang sudah lewat end_date
  // diturunkan deriveStatus ke EXPIRED dan tidak boleh tampil "Aktif".
  if (status === 'ACTIVE') {
    return (
      <Banner
        tone="primary"
        icon={<Crown size={20} />}
        label={t('planProName')}
        status={t('statusActive')}
        body={membership?.end_date ? t('planValidUntil', { date: formatDeadline(membership.end_date) }) : t('planProAllFeatures')}
      />
    )
  }

  // EXPIRED: trial/langganan berakhir — usaha terkunci.
  return (
    <Banner
      tone="destructive"
      icon={<XCircle size={20} />}
      label={t('planExpiredName')}
      status={t('planLimitedAccess')}
      body={`${membership?.end_date ? `${t('planEndedOn', { date: formatDeadline(membership.end_date) })} ` : ''}${t('planExpiredBody')}`}
    />
  )
}
