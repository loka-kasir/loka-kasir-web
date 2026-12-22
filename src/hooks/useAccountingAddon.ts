import { useQuery } from '@tanstack/react-query'
import { getAccountingAddon } from '@/api/accountingAddon'

/** Keadaan add-on Akuntansi usaha ini; `undefined` selama dimuat atau gagal. */
export function useAccountingAddon() {
  return useQuery({
    queryKey: ['accounting-addon'],
    queryFn: async () => (await getAccountingAddon()).data.data,
    staleTime: 60_000,
    retry: false,
  })
}

/**
 * Boleh menawarkan pembelian? Akun demo tidak pernah perlu membayar, dan
 * server menandainya lewat `source: 'demo'` di keadaan add-on. Selama dimuat
 * jawabannya belum, supaya tombol beli tidak sempat berkedip di akun demo;
 * bila gagal dimuat tetap boleh, supaya toko sungguhan tidak kehilangan
 * tombol bayarnya.
 */
export function useCanPurchase(): boolean {
  const { data, isPending } = useAccountingAddon()
  return !isPending && data?.source !== 'demo'
}
