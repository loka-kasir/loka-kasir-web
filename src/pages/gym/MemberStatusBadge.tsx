import Badge, { type BadgeVariant } from '@/components/ui/Badge'
import type { MemberStatus } from '@/api/gym'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

const STATUS: Record<MemberStatus, { key: MessageKey; variant: BadgeVariant }> = {
  ACTIVE: { key: 'gmStatusActive', variant: 'green' },
  EXPIRING: { key: 'gmStatusExpiring', variant: 'yellow' },
  EXPIRED: { key: 'gmStatusExpired', variant: 'red' },
  FROZEN: { key: 'gmStatusFrozen', variant: 'blue' },
  UPCOMING: { key: 'gmStatusUpcoming', variant: 'purple' },
  NONE: { key: 'gmStatusNone', variant: 'gray' },
}

export function MemberStatusBadge({ status }: { status: MemberStatus }) {
  const s = STATUS[status] ?? STATUS.NONE
  return <Badge variant={s.variant}>{t(s.key)}</Badge>
}
