import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import * as Loka from '@/components/icons/loka'
import { PublicHeader, HeaderChip, PoweredByLoka, PublicLoading, PublicNotice } from './PublicChrome'
import { usePublicLocale } from './publicLocale'
import { getPublicBalance } from '@/api/public'
import { t } from '@/lib/i18n'
import { displayedText as titleCase } from '@/lib/textCase'
import BalanceView from './BalanceView'

/**
 * Halaman cek saldo yang dibuka pelanggan sendiri dari tautan kiriman kasir.
 *
 * Saldo titipan adalah uang pelanggan yang dipegang toko — ia berhak tahu
 * sisanya tanpa harus bertanya ke kasir. Hanya data pelanggan pemilik tautan
 * yang ditampilkan; tautannya bisa diganti kasir bila terkirim ke orang lain.
 */
export default function BalanceCheckPage() {
  usePublicLocale()
  const { token = '' } = useParams()
  const { data, isLoading, isError } = useQuery({
    queryKey: ['public-balance', token],
    queryFn: async () => (await getPublicBalance(token)).data.data,
    enabled: !!token,
    retry: false,
    refetchOnWindowFocus: true,
  })

  if (isLoading) {
    return <PublicLoading />
  }
  if (isError || !data) {
    return (
      <PublicNotice icon={Loka.Wallet} title={t('balInvalid')} />
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      <PublicHeader name={titleCase(data.business_name)} motif={Loka.Wallet}
        actions={<HeaderChip icon={Loka.Wallet}>{t('bqTitle')}</HeaderChip>} />
      <div className="relative max-w-md mx-auto px-4 -mt-5 space-y-4">
        <BalanceView data={data} footnote={t('balFootnote')} />
      </div>
      <PoweredByLoka />
    </div>
  )
}
