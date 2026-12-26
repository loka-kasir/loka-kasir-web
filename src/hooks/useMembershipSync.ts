import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getActiveMembership } from '@/api/membership'
import { useAuthStore } from '@/store/authStore'
import { useSubscriptionStore } from '@/store/subscriptionStore'

/**
 * Membership terbaru dari server, diselaraskan ke authStore dan status
 * langganan supaya banner, layar tertutup, dan tombol ubah tidak memakai data
 * login basi — mis. setelah membayar perpanjangan tanpa masuk ulang.
 */
export function useMembershipSync(enabled: boolean) {
  const query = useQuery({
    queryKey: ['membership'],
    queryFn: () => getActiveMembership(),
    enabled,
    staleTime: 5 * 60 * 1000,
  })
  const membership = query.data?.data?.data
  const fetchedAt = query.dataUpdatedAt
  const setMembership = useAuthStore((s) => s.setMembership)
  const syncSubscription = useSubscriptionStore((s) => s.syncFromMembership)

  useEffect(() => {
    if (!membership) return
    setMembership(membership)
    syncSubscription(membership, fetchedAt)
  }, [membership, fetchedAt, setMembership, syncSubscription])

  return { membership, refetch: query.refetch, isFetching: query.isFetching }
}
