import { useAuthStore } from '@/store/authStore'
import { deriveStatus, isClosed, useSubscriptionStore, type SubscriptionStatus } from '@/store/subscriptionStore'
import type { Membership } from '@/types'

/** Status efektif: sinyal langsung (GET /membership terbaru atau 402) menang
 * atas membership yang tersimpan sejak login. */
export function effectiveStatus(
  override: SubscriptionStatus | null,
  membership: Membership | null | undefined,
): SubscriptionStatus {
  return override ?? deriveStatus(membership)
}

/** Status langganan usaha yang sedang masuk: ACTIVE | TRIAL | EXPIRED. */
export function useSubscriptionStatus(): SubscriptionStatus {
  const override = useSubscriptionStore((s) => s.status)
  const membership = useAuthStore((s) => s.user?.business?.membership)
  return effectiveStatus(override, membership)
}

/** Kapan usaha ini ditutup setelah berakhir; null = tidak ada penutupan. */
export function useClosesAt(): string | null {
  const live = useSubscriptionStore((s) => s.closesAt)
  const membership = useAuthStore((s) => s.user?.business?.membership)
  return (live === undefined ? membership?.closes_at : live) ?? null
}

/** true = usaha ditutup: hanya layar perpanjang, pembayaran, dan unduh data. */
export function useIsClosed(): boolean {
  const hasUser = useAuthStore((s) => s.user !== null)
  return isClosed(useSubscriptionStatus(), useClosesAt()) && hasUser
}

/**
 * false saat langganan berakhir. Pakai untuk mematikan atau
 * menyembunyikan tombol tambah/ubah/hapus; server tetap menolak penulisan
 * dengan 402 SUBSCRIPTION_EXPIRED bila ada yang lolos.
 *
 * Di luar sesi dasbor (halaman publik, portal mitra) selalu true — kunci
 * langganan hanya berlaku untuk usaha yang sedang masuk.
 */
export function useCanWrite(): boolean {
  const hasUser = useAuthStore((s) => s.user !== null)
  const status = useSubscriptionStatus()
  return !hasUser || status !== 'EXPIRED'
}
