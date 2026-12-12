import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import * as Loka from '@/components/icons/loka'
import { PublicHeader, HeaderChip, PoweredByLoka } from './PublicChrome'
import { usePublicLocale } from './publicLocale'
import { getRentalBoard, type PublicRentalBoardUnit, type RentalBoardStatus } from '@/api/public'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

/** Selang memuat ulang: unit mulai dan selesai dipakai sepanjang waktu. */
const REFRESH_MS = 20_000

const clockOf = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

const STATUS: Record<RentalBoardStatus, { label: MessageKey; card: string; badge: string }> = {
  available: { label: 'ubAvailable', card: 'ring-2 ring-emerald-500/70 bg-emerald-50', badge: 'bg-emerald-600 text-white' },
  in_use: { label: 'ubInUse', card: 'ring-1 ring-gray-200/80 bg-white', badge: 'bg-gray-100 text-gray-700' },
  paused: { label: 'ubPaused', card: 'ring-1 ring-gray-200/80 bg-white', badge: 'bg-gray-100 text-gray-700' },
  finishing: { label: 'ubFinishing', card: 'ring-1 ring-amber-300 bg-amber-50', badge: 'bg-amber-100 text-amber-800' },
  pending: { label: 'ubPending', card: 'ring-1 ring-gray-200/80 bg-white', badge: 'bg-blue-50 text-blue-700' },
  reserved: { label: 'ubReserved', card: 'ring-1 ring-gray-200/80 bg-white', badge: 'bg-blue-50 text-blue-700' },
}

/**
 * QR "Unit Kosong" — satu QR statis per outlet rental (PS, biliar), ditempel
 * di pintu atau dibagikan di WA/IG.
 *
 * Pembeli melihat unit mana yang kosong, mana yang sedang dipakai beserta
 * perkiraan selesainya, tanpa bertanya ke kasir. Hanya untuk dilihat: sewa
 * tetap dimulai dari QR yang menempel di unitnya, supaya tidak ada yang
 * "mengambil" unit dari rumah.
 */
export default function RentalBoardPage() {
  usePublicLocale()
  const { token = '' } = useParams()
  const { data, isLoading, isError, dataUpdatedAt } = useQuery({
    queryKey: ['rental-board', token],
    queryFn: async () => (await getRentalBoard(token)).data.data,
    enabled: !!token,
    retry: false,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  })
  // Jam server dikurangi jam HP: sisa waktu tetap benar walau jam HP meleset.
  const skew = data ? new Date(data.server_time).getTime() - dataUpdatedAt : 0
  const now = useNow() + skew

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
      </div>
    )
  }
  if (isError || !data) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-gray-100 text-gray-500 flex items-center justify-center mb-4">
          <Loka.Qr size={30} />
        </div>
        <p className="text-sm text-gray-600">{t('ubInvalid')}</p>
      </div>
    )
  }

  const total = data.units.length
  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      <PublicHeader logo={data.business_logo} name={data.business_name} subtitle={data.outlet_name} motif={Loka.Gamepad}
        actions={<HeaderChip icon={Loka.Gamepad}>{t('ubTitle')}</HeaderChip>} />

      <div className="relative max-w-2xl mx-auto px-4 -mt-5 space-y-3">
        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-gray-200/70 p-4 space-y-1">
          {total === 0
            ? <p className="text-sm text-gray-600">{t('ubNoUnits')}</p>
            : <>
              <p className={`text-lg font-bold ${data.available > 0 ? 'text-emerald-700' : 'text-gray-900'}`}>
                {t('ubSummary', { free: data.available, units: total })}
              </p>
              <p className="text-xs text-gray-600">{data.available > 0 ? t('ubHint') : t('ubAllBusy')}</p>
            </>}
          <p className="text-[11px] text-gray-400 pt-1">
            {t('ubUpdated', { time: new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) })}
          </p>
        </div>

        {total > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {data.units.map((u, i) => <UnitCard key={`${u.name}-${i}`} unit={u} now={now} />)}
          </div>
        )}
      </div>
      <PoweredByLoka />
    </div>
  )
}

/** Jam yang berdetak tiap 30 detik agar "Sisa ± n mnt" ikut turun di antara muat ulang. */
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

function UnitCard({ unit, now }: { unit: PublicRentalBoardUnit; now: number }) {
  const style = STATUS[unit.status] ?? STATUS.in_use
  return (
    <div className={`rounded-2xl px-3 py-3 ${style.card}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-base font-bold text-gray-900 truncate uppercase">{unit.name}</p>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}>{t(style.label)}</span>
      </div>
      {unit.product && <p className="text-xs text-gray-500 truncate mt-0.5">{unit.product}</p>}
      <UnitTime unit={unit} now={now} />
    </div>
  )
}

function UnitTime({ unit, now }: { unit: PublicRentalBoardUnit; now: number }) {
  if (unit.status === 'finishing') {
    return <p className="text-xs text-amber-800 mt-2">{t('ubFinishingHint')}</p>
  }
  if (unit.status !== 'in_use' && unit.status !== 'paused') return null
  if (unit.ends_at) {
    const minutes = Math.ceil((new Date(unit.ends_at).getTime() - now) / 60_000)
    return (
      <div className="mt-2 text-xs text-gray-700 flex items-center gap-1">
        <Loka.Clock size={13} className="text-gray-400 shrink-0" />
        <span className="truncate">
          {minutes <= 0 ? t('ubOvertime') : `${t('ubEndsAt', { time: clockOf(unit.ends_at) })} · ${t('ubEndsIn', { minutes })}`}
        </span>
      </div>
    )
  }
  if (unit.started_at) {
    return (
      <div className="mt-2 text-xs text-gray-700 flex items-center gap-1">
        <Loka.Clock size={13} className="text-gray-400 shrink-0" />
        <span className="truncate">{t('ubSince', { time: clockOf(unit.started_at) })}</span>
      </div>
    )
  }
  return null
}
