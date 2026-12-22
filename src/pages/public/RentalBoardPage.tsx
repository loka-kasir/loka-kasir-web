import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import * as Loka from '@/components/icons/loka'
import { PublicHeader, HeaderChip, PoweredByLoka } from './PublicChrome'
import { usePublicLocale } from './publicLocale'
import { getRentalBoard, type PublicRentalBoardUnit, type RentalBoardStatus } from '@/api/public'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'
import { durationText } from './publicBookingTime'
import { activeMoney } from '@/lib/money'

/** Selang memuat ulang: unit mulai dan selesai dipakai sepanjang waktu. */
const REFRESH_MS = 20_000

const clockOf = (iso: string) =>
  new Date(iso).toLocaleTimeString(activeMoney().intlLocale, { hour: '2-digit', minute: '2-digit' })

const STATUS: Record<RentalBoardStatus, { label: MessageKey; card: string; badge: string }> = {
  available: { label: 'ubAvailable', card: 'ring-2 ring-emerald-500/70 bg-emerald-50', badge: 'bg-emerald-600 text-white' },
  in_use: { label: 'ubInUse', card: 'ring-1 ring-gray-200/80 bg-white', badge: 'bg-gray-100 text-gray-700' },
  paused: { label: 'ubPaused', card: 'ring-1 ring-gray-200/80 bg-white', badge: 'bg-gray-100 text-gray-700' },
  finishing: { label: 'ubFinishing', card: 'ring-1 ring-amber-300 bg-amber-50', badge: 'bg-amber-100 text-amber-800' },
  pending: { label: 'ubPending', card: 'ring-1 ring-gray-200/80 bg-white', badge: 'bg-blue-50 text-blue-700' },
  reserved: { label: 'ubReserved', card: 'ring-1 ring-gray-200/80 bg-white', badge: 'bg-blue-50 text-blue-700' },
}

type Filter = 'all' | 'free' | 'busy' | 'booked'

const inFilter = (u: PublicRentalBoardUnit, f: Filter) => {
  switch (f) {
    case 'free': return u.status === 'available'
    case 'busy': return u.status === 'in_use' || u.status === 'paused' || u.status === 'finishing'
    case 'booked': return u.status === 'pending' || u.status === 'reserved' || !!u.next_booking_at
    default: return true
  }
}

/**
 * QR "Unit Kosong" — satu QR statis per outlet rental (PS, biliar), ditempel
 * di pintu atau dibagikan di WA/IG.
 *
 * Pembeli melihat unit mana yang kosong, mana yang sedang dipakai beserta
 * jenis mainnya (main bebas atau paket) dan perkiraan selesainya, serta jam
 * pesanan berikutnya — tanpa bertanya ke kasir. Nama unit tampil utuh:
 * "C1_PlayStation 5" yang terpotong jadi "C1_Pla…" tidak membedakan PS4 dari
 * PS5. Bila toko membuka booking online, unit bisa dipesan untuk nanti dari
 * sini; memulai sewa sekarang tetap dari QR di unitnya.
 */
export default function RentalBoardPage() {
  usePublicLocale()
  const { token = '' } = useParams()
  const [filter, setFilter] = useState<Filter>('all')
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
  const booking = !!data.booking_enabled
  const counts: Record<Filter, number> = {
    all: total,
    free: data.units.filter((u) => inFilter(u, 'free')).length,
    busy: data.units.filter((u) => inFilter(u, 'busy')).length,
    booked: data.units.filter((u) => inFilter(u, 'booked')).length,
  }
  const shown = data.units.filter((u) => inFilter(u, filter))
  const filters: [Filter, MessageKey][] = [
    ['all', 'ubFilterAll'], ['free', 'ubFilterFree'], ['busy', 'ubFilterBusy'], ['booked', 'ubFilterBooked'],
  ]
  return (
    <div className={`min-h-screen bg-gray-50 ${booking ? 'pb-28' : 'pb-10'}`}>
      <PublicHeader logo={data.business_logo} name={data.business_name} subtitle={data.outlet_name} motif={Loka.Gamepad}
        actions={<HeaderChip icon={Loka.Gamepad}>{t('ubTitle')}</HeaderChip>} />

      <div className="relative max-w-2xl mx-auto px-4 -mt-5 space-y-3">
        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-gray-200/70 p-4 space-y-1">
          {total === 0
            ? <p className="text-sm text-gray-600">{t('ubNoUnits')}</p>
            : <>
              <p className={`text-lg font-semibold ${data.available > 0 ? 'text-emerald-700' : 'text-gray-900'}`}>
                {t('ubSummary', { free: data.available, units: total })}
              </p>
              <p className="text-xs text-gray-600">
                {booking ? t('ubHintBooking') : data.available > 0 ? t('ubHint') : t('ubAllBusy')}
              </p>
            </>}
          <p className="text-[11px] text-gray-500 pt-1">
            {t('ubUpdated', { time: new Date(dataUpdatedAt).toLocaleTimeString(activeMoney().intlLocale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }) })}
          </p>
        </div>

        {total > 0 && (
          <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1" role="tablist">
            {filters.map(([key, label]) => {
              const active = filter === key
              return (
                <button key={key} type="button" role="tab" aria-selected={active} onClick={() => setFilter(key)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-sm font-semibold ring-1 transition ${
                    active ? 'bg-blue-600 text-white ring-blue-600' : 'bg-white text-gray-700 ring-gray-200'}`}>
                  {t(label)} <span className={active ? 'text-white/80' : 'text-gray-400'}>{counts[key]}</span>
                </button>
              )
            })}
          </div>
        )}

        {total > 0 && (shown.length === 0
          ? <p className="text-sm text-gray-500 text-center py-6">{t('ubFilterEmpty')}</p>
          : (
            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-3 gap-2">
              {shown.map((u, i) => (
                <UnitCard key={`${u.name}-${i}`} unit={u} now={now}
                  bookHref={booking && u.id ? `/unit/${token}/booking?unit=${u.id}` : null} />
              ))}
            </div>
          ))}
      </div>

      {booking && (
        <div className="fixed inset-x-0 bottom-0 z-10 bg-white/95 backdrop-blur border-t border-gray-200">
          <div className="max-w-2xl mx-auto px-4 py-3">
            <Link to={`/unit/${token}/booking`}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-blue-600 text-white text-sm font-semibold active:bg-blue-700">
              <Loka.CalendarCheck size={18} /> {t('ubBookCta')}
            </Link>
            <p className="text-[11px] text-gray-500 text-center mt-1.5">{t('ubBookCtaHint')}</p>
          </div>
        </div>
      )}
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

/** "Main bebas (per jam)" / "Paket 3 jam" — jenis main sesi yang sedang berjalan. */
function modeLabel(unit: PublicRentalBoardUnit): string | null {
  if (unit.mode === 'METER') return t('ubModeMeter')
  if ((unit.mode === 'PAKET' || unit.mode === 'FLAT') && unit.planned_minutes) {
    return t(unit.mode === 'FLAT' ? 'ubModeFlat' : 'ubModePackage', { duration: durationText(unit.planned_minutes) })
  }
  return null
}

function UnitCard({ unit, now, bookHref }: { unit: PublicRentalBoardUnit; now: number; bookHref: string | null }) {
  const style = STATUS[unit.status] ?? STATUS.in_use
  const busy = unit.status === 'in_use' || unit.status === 'paused'
  const mode = busy ? modeLabel(unit) : null
  return (
    <div className={`rounded-2xl px-3 py-3 flex flex-col ${style.card}`}>
      <span className={`self-start rounded-full px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}>{t(style.label)}</span>
      {/* Utuh, tidak dipotong: nomor unit sering membawa jenis konsolnya. */}
      <p className="mt-1.5 text-[15px] font-semibold leading-snug text-gray-900 break-words">{unit.name}</p>
      {unit.product && <p className="text-xs text-gray-500 leading-snug break-words mt-0.5">{unit.product}</p>}
      {mode && (
        <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
          <Loka.Gamepad size={13} className="shrink-0" /> {mode}
        </p>
      )}
      <UnitTime unit={unit} now={now} />
      {unit.status === 'available' && (
        <p className={`mt-2 text-xs ${unit.next_booking_at ? 'text-amber-800 font-semibold' : 'text-emerald-800'}`}>
          {unit.next_booking_at ? t('ubFreeUntil', { time: clockOf(unit.next_booking_at) }) : t('ubPlayNow')}
        </p>
      )}
      {unit.status !== 'available' && unit.next_booking_at && (
        <p className="mt-1 text-[11px] text-gray-500">{t('ubBookedFrom', { time: clockOf(unit.next_booking_at) })}</p>
      )}
      {bookHref && (
        <Link to={bookHref}
          className="mt-auto pt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
          <Loka.CalendarCheck size={13} /> {t('ubBookUnit')} <Loka.ChevronRight size={12} />
        </Link>
      )}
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
      <div className="mt-1 text-xs text-gray-700 flex items-start gap-1">
        <Loka.Clock size={13} className="text-gray-400 shrink-0 mt-px" />
        <span>
          {minutes <= 0 ? t('ubOvertime') : (
            <><b className="font-semibold">{t('ubEndsIn', { minutes })}</b> · {t('ubEndsAt', { time: clockOf(unit.ends_at) })}</>
          )}
        </span>
      </div>
    )
  }
  if (unit.started_at) {
    return (
      <div className="mt-1 text-xs text-gray-700 flex items-start gap-1">
        <Loka.Clock size={13} className="text-gray-400 shrink-0 mt-px" />
        <span>{t('ubSince', { time: clockOf(unit.started_at) })}</span>
      </div>
    )
  }
  return null
}
