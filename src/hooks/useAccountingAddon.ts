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
