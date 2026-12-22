import { useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import * as Loka from '@/components/icons/loka'
import { PublicHeader, HeaderChip, PoweredByLoka } from './PublicChrome'
import { usePublicLocale } from './publicLocale'
import { cancelUnitBooking, getUnitBooking, payUnitBooking, type PublicUnitBooking } from '@/api/public'
import { formatCurrency } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { contactUrl, durationText, formatRange } from './publicBookingTime'
import { publicErrorText } from './publicErrors'
import { PickupPay } from './PublicMenuPage'
import { bookingState, type BookingTone as Tone } from './unitBooking'

const toneStyle: Record<Tone, { tile: string; icon: ReactNode }> = {
  success: { tile: 'bg-emerald-50 text-emerald-600 ring-emerald-100', icon: <Loka.CheckCircle size={30} /> },
  warning: { tile: 'bg-amber-50 text-amber-600 ring-amber-100', icon: <Loka.Hourglass size={30} /> },
  info: { tile: 'bg-blue-50 text-blue-600 ring-blue-100', icon: <Loka.CalendarCheck size={30} /> },
  neutral: { tile: 'bg-gray-100 text-gray-500 ring-gray-200', icon: <Loka.XCircle size={30} /> },
}

/**
 * "Booking saya" — halaman satu pemesanan unit, dibuka lagi lewat link yang
 * sama kapan saja. Menjawab yang ditanyakan pemesan: sudah aman belum, jam
 * berapa, unit yang mana, harus bayar berapa, dan apa yang dilakukan saat
 * datang. Bayar QRIS dan batal juga dari sini.
 */
export default function UnitBookingManagePage() {
  usePublicLocale()
  const { token = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const [paying, setPaying] = useState(params.get('pay') === '1')
  const [confirmCancel, setConfirmCancel] = useState(false)

  const query = useQuery({
    queryKey: ['unit-booking-manage', token],
    queryFn: () => getUnitBooking(token).then((r) => r.data.data),
    enabled: !!token,
    retry: false,
    // Menunggu lunas atau dicek kasir: diperbarui sendiri.
    refetchInterval: (q) => {
      const b = q.state.data
      return b && b.status === 'BOOKED' && (b.pay_order_id || b.payment_claimed) ? 10_000 : false
    },
  })
  const b = query.data
  const refresh = (next: PublicUnitBooking) => queryClient.setQueryData(['unit-booking-manage', token], next)

  const pay = useMutation({
    mutationFn: () => payUnitBooking(token).then((r) => r.data.data),
    onSuccess: (next) => { refresh(next); if (next.pay_order_id) setPaying(true) },
    onError: (err) => toast.error(publicErrorText(err, 'unbFailed')),
  })
  const cancel = useMutation({
    mutationFn: () => cancelUnitBooking(token).then((r) => r.data.data),
    onSuccess: (next) => { refresh(next); setConfirmCancel(false); toast.success(t('unbCanceledToast')) },
    onError: (err) => { setConfirmCancel(false); toast.error(publicErrorText(err, 'unbFailed')) },
  })

  if (query.isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
      </div>
    )
  }
  if (!b) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-gray-100 text-gray-500 flex items-center justify-center mb-4">
          <Loka.CalendarCheck size={30} />
        </div>
        <p className="text-sm text-gray-600">{publicErrorText(query.error, 'errUnitBookingNotFound')}</p>
      </div>
    )
  }

  if (paying && b.pay_order_id && b.status === 'BOOKED' && b.paid_amount <= 0) {
    return (
      <PickupPay orderId={b.pay_order_id}
        onBack={() => {
          setPaying(false)
          if (params.get('pay')) setParams({}, { replace: true })
          void query.refetch()
        }} />
    )
  }

  const state = bookingState(b)
  const tone = toneStyle[state.tone]
  const when = formatRange(b.start_at, b.end_at, b.timezone)
  const active = b.status === 'BOOKED'
  const due = Math.max(0, b.estimate - b.paid_amount)

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      <PublicHeader logo={b.business_logo} name={b.business_name} subtitle={b.outlet_name} motif={Loka.CalendarCheck}
        actions={<HeaderChip icon={Loka.CalendarCheck}>{t('unbMineTitle')}</HeaderChip>} />
      <div className="relative max-w-2xl mx-auto px-4 -mt-5 space-y-3">
        <section className="bg-white rounded-2xl shadow-sm ring-1 ring-gray-200/70 p-5 text-center space-y-2">
          <div className={`w-16 h-16 mx-auto rounded-2xl ring-4 flex items-center justify-center ${tone.tile}`}>{tone.icon}</div>
          <h2 className="text-lg font-semibold text-gray-900">{t(state.title)}</h2>
          <p className="text-sm text-gray-600">
            {t(state.body, { name: b.customer_name, amount: formatCurrency(b.paid_amount) })}
          </p>
        </section>

        <section className="bg-white rounded-2xl shadow-sm ring-1 ring-gray-200/70 p-4">
          <p className="text-xl font-semibold text-gray-900 break-words leading-tight">{b.unit_name}</p>
          {b.product_name && <p className="text-sm text-gray-500 break-words">{b.product_name}</p>}
          <dl className="mt-3 pt-3 border-t border-gray-100 space-y-2 text-sm">
            <Row icon={<Loka.Calendar size={16} />} label={when} />
            <Row icon={<Loka.Timer size={16} />} label={durationText(b.minutes)} />
            <Row icon={<Loka.User size={16} />} label={b.customer_name} />
          </dl>
          {b.estimate > 0 && (
            <div className="mt-3 pt-3 border-t border-gray-100 space-y-1 text-sm">
              <Money label={t('unbSummaryEstimate')} value={formatCurrency(b.estimate)} />
              {b.paid_amount > 0 && <Money label={t('unbPaid')} value={`−${formatCurrency(b.paid_amount)}`} tone="text-emerald-700" />}
              {active && <Money label={t('unbToPayAtCashier')} value={formatCurrency(due)} strong />}
              {b.mode === 'METER' && <p className="text-[11px] text-gray-500">{t('unbEstimateMeterHint')}</p>}
            </div>
          )}
        </section>

        {active && (b.pay_order_id && !b.payment_claimed ? (
          <button type="button" onClick={() => setPaying(true)}
            className="w-full py-3.5 rounded-2xl bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-2 active:bg-blue-700">
            <Loka.Qr size={18} /> {t('unbContinuePay')}
          </button>
        ) : b.can_pay && (
          <button type="button" onClick={() => pay.mutate()} disabled={pay.isPending}
            className="w-full py-3.5 rounded-2xl bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60 active:bg-blue-700">
            <Loka.Qr size={18} /> {pay.isPending ? t('unbSubmitting') : t('unbPayButton', { amount: formatCurrency(due) })}
          </button>
        ))}

        {b.contact_phone && (
          <a href={contactUrl(b.contact_phone, t('unbContactText', { store: b.business_name }))}
            target="_blank" rel="noreferrer"
            className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-emerald-50 text-emerald-700 text-sm font-semibold ring-1 ring-emerald-200">
            <Loka.Whatsapp size={16} /> {t('unbContact')}
          </a>
        )}

        <div className="bg-white rounded-2xl ring-1 ring-gray-200/70 px-4 py-3 flex items-center gap-3">
          <Loka.Link size={18} className="text-gray-400 shrink-0" />
          <p className="flex-1 text-xs text-gray-600">{t('unbSaveLink')}</p>
          <button type="button" className="shrink-0 text-xs font-semibold text-blue-700"
            onClick={() => {
              void navigator.clipboard?.writeText(b.manage_url || window.location.href)
                .then(() => toast.success(t('unbLinkCopied')))
            }}>
            {t('unbCopyLink')}
          </button>
        </div>

        <div className="flex flex-col items-center gap-2 pt-1">
          {b.board_url && (
            <Link to={new URL(b.board_url).pathname} className="text-sm font-semibold text-blue-700 inline-flex items-center gap-1.5">
              <Loka.Gamepad size={16} /> {b.status === 'BOOKED' ? t('unbBoard') : t('unbAgain')}
            </Link>
          )}
          {b.can_cancel && (confirmCancel ? (
            <div className="w-full bg-red-50 rounded-2xl p-4 space-y-3 ring-1 ring-red-100">
              <p className="text-sm text-red-800">{t('unbCancelConfirm')}</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setConfirmCancel(false)}
                  className="flex-1 py-2.5 rounded-xl bg-white text-gray-700 text-sm font-semibold ring-1 ring-gray-200">
                  {t('unbBackToBooking')}
                </button>
                <button type="button" onClick={() => cancel.mutate()} disabled={cancel.isPending}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold disabled:opacity-60">
                  {cancel.isPending ? t('unbSubmitting') : t('unbCancel')}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmCancel(true)} className="text-sm font-semibold text-red-600 py-1">
              {t('unbCancel')}
            </button>
          ))}
        </div>
      </div>
      <PoweredByLoka />
    </div>
  )
}

function Row({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <div className="flex items-start gap-2.5 text-gray-800">
      <span className="text-gray-400 mt-0.5 shrink-0">{icon}</span>
      <span className="font-semibold break-words">{label}</span>
    </div>
  )
}

function Money({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-gray-500">{label}</span>
      <span className={`${strong ? 'font-semibold text-gray-900' : 'font-semibold'} ${tone ?? 'text-gray-800'}`}>{value}</span>
    </div>
  )
}
