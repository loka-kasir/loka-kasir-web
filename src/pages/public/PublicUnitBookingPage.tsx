import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import * as Loka from '@/components/icons/loka'
import { PublicHeader, HeaderChip, PoweredByLoka } from './PublicChrome'
import { usePublicLocale } from './publicLocale'
import { createUnitBooking, getUnitBookingInfo, type PublicUnitBookingUnit } from '@/api/public'
import { formatCurrency } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { StepCard, SlotPicker } from './BookingParts'
import { contactUrl, durationText, formatRange, wallToIso, zoneOffset } from './publicBookingTime'
import { publicErrorText } from './publicErrors'
import { dayChips, estimate, rateLabel, unitSlots } from './unitBooking'

/**
 * Booking unit online — dibuka dari QR "Unit Kosong" (tombol "Booking unit"
 * atau "Booking" di kartu unit, yang memilihkan unitnya lewat ?unit=).
 *
 * Langkahnya disusun seperti pembeli berpikir di depan pintu rental: unit mana
 * (PS5 atau Nintendo), hari apa, main berapa lama, jam berapa — lalu nama dan
 * WhatsApp. Pembayaran di akhir: QRIS sekarang supaya unitnya aman, atau di
 * kasir saat datang. Setelah berhasil, halaman pindah ke "booking saya" yang
 * bisa dibuka lagi kapan pun.
 */
export default function PublicUnitBookingPage() {
  usePublicLocale()
  const { token = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [date, setDate] = useState<string | null>(null)
  const [unitId, setUnitId] = useState<string | null>(params.get('unit'))
  const [duration, setDuration] = useState<number | null>(null)
  const [start, setStart] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [payNow, setPayNow] = useState(true)
  const timeRef = useRef<HTMLDivElement>(null)
  const detailsRef = useRef<HTMLDivElement>(null)

  const query = useQuery({
    queryKey: ['unit-booking', token, date],
    queryFn: () => getUnitBookingInfo(token, date ?? '').then((r) => r.data.data),
    enabled: !!token,
    retry: false,
    placeholderData: (prev) => prev,
  })
  const info = query.data
  const unit: PublicUnitBookingUnit | undefined = info?.units.find((u) => u.id === unitId)
  const product = unit?.product ?? null
  const dur = product && duration && product.durations.includes(duration)
    ? duration
    : product?.durations.find((d) => d === 120) ?? product?.durations[0] ?? null
  const options = info && unit && dur ? unitSlots(info, unit, dur) : []
  // Jam yang dipilih tetapi sesudah dimuat ulang (tanggal lain, gagal kirim)
  // ternyata sudah terisi dianggap belum dipilih — tidak dikirim lalu ditolak.
  const chosenFree = start != null && options.some((o) => o.minute === start && o.state === 'free')
  const picked = chosenFree ? start : null
  const days = info ? dayChips(info.today, info.last_date) : []
  const price = product && dur ? estimate(product, dur) : 0
  const payable = !!info?.pay_now && price > 0

  // Unit dipilih dari kartu papan: langsung ke langkah tanggal/jam.
  useEffect(() => {
    if (params.get('unit') && info) timeRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [info, params])

  useEffect(() => {
    if (start != null) detailsRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [start])

  const book = useMutation({
    mutationFn: () => {
      if (!info || !unit || picked == null || !dur) throw new Error('incomplete')
      const offset = zoneOffset(info.timezone, new Date(`${info.date}T12:00:00Z`))
      return createUnitBooking(token, {
        table_id: unit.id,
        start_at: wallToIso(info.date, picked, offset),
        minutes: dur,
        customer_name: name.trim(),
        customer_phone: phone.trim(),
        note: note.trim() || undefined,
        pay_now: payable && payNow,
      }).then((r) => r.data.data)
    },
    onSuccess: (r) => {
      navigate(`/unit-booking/${r.manage_token}${r.pay_order_id ? '?pay=1' : ''}`, { replace: true })
    },
    onError: () => { void query.refetch() },
  })

  if (query.isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
      </div>
    )
  }
  if (!info) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6 text-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-gray-100 text-gray-500 flex items-center justify-center">
          <Loka.CalendarCheck size={30} />
        </div>
        <p className="text-sm text-gray-600 max-w-xs">{query.isError ? publicErrorText(query.error, 'unbInvalid') : t('unbInvalid')}</p>
        <Link to={`/unit/${token}`} className="px-4 py-2 rounded-xl bg-blue-50 text-blue-700 text-sm font-semibold">
          {t('unbBoard')}
        </Link>
      </div>
    )
  }

  const chip = (active: boolean) =>
    `px-3 py-2 rounded-xl text-sm font-semibold ring-1 transition ${
      active ? 'bg-blue-600 text-white ring-blue-600' : 'bg-white text-gray-800 ring-gray-200 hover:ring-blue-300'}`
  const input = 'w-full px-3 py-2.5 text-sm bg-gray-50 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500'
  const submitError = book.isError ? publicErrorText(book.error, 'unbFailed') : null
  const canSubmit = !!unit && !!dur && chosenFree && name.trim().length > 0 && phone.replace(/\D/g, '').length >= 9 && !book.isPending
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (canSubmit) book.mutate()
  }
  const offset = zoneOffset(info.timezone, new Date(`${info.date}T12:00:00Z`))
  const when = picked != null && dur ? formatRange(wallToIso(info.date, picked, offset), wallToIso(info.date, picked + dur, offset), info.timezone) : ''

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      <PublicHeader logo={info.business_logo} name={info.business_name} subtitle={info.outlet_name} motif={Loka.CalendarCheck}
        actions={<HeaderChip icon={Loka.CalendarCheck}>{t('unbTitle')}</HeaderChip>} />
      <form onSubmit={submit} className="relative max-w-2xl mx-auto px-4 -mt-5 space-y-3">
        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-gray-200/70 px-4 py-3 flex items-start gap-3">
          <p className="flex-1 text-sm text-gray-600">{t('unbIntro')}</p>
          <Link to={`/unit/${token}`} className="shrink-0 text-xs font-semibold text-blue-700 inline-flex items-center gap-1 pt-0.5">
            <Loka.Gamepad size={14} /> {t('unbBoard')}
          </Link>
        </div>

        <StepCard n={1} title={t('unbStepUnit')} done={!!unit}>
          <div className="grid grid-cols-2 gap-2">
            {info.units.map((u) => {
              const active = u.id === unitId
              const disabled = !u.product
              const inUse = u.busy.some((b) => b.kind === 'in_use')
              const booked = u.busy.filter((b) => b.kind === 'booked').length
              return (
                <button key={u.id} type="button" disabled={disabled} aria-pressed={active}
                  onClick={() => { setUnitId(u.id); setStart(null); setDuration(null) }}
                  className={`text-left rounded-xl px-2 py-2.5 ring-1 min-[360px]:px-3 transition disabled:opacity-50 ${
                    active ? 'bg-blue-50 ring-2 ring-blue-600' : 'bg-white ring-gray-200 hover:ring-blue-300'}`}>
                  <span className="flex items-start gap-1.5 min-[360px]:gap-2">
                    <span className={`mt-0.5 w-4 h-4 shrink-0 rounded-full ring-2 flex items-center justify-center ${
                      active ? 'ring-blue-600 bg-blue-600' : 'ring-gray-300 bg-white'}`}>
                      {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-gray-900 break-words leading-snug">{u.name}</span>
                      {u.product ? (
                        <>
                          <span className="block text-xs text-gray-500 break-words">{u.product.name}</span>
                          <span className="block text-xs font-semibold text-blue-700 mt-0.5">{rateLabel(u.product)}</span>
                        </>
                      ) : (
                        <span className="block text-xs text-gray-500">{t('unbNotBookable')}</span>
                      )}
                      {u.product && (
                        <span className={`block text-[11px] mt-1 ${inUse || booked ? 'text-amber-700' : 'text-emerald-700'}`}>
                          {inUse ? t('unbBusyNow') : booked ? t('unbBookedCount', { n: booked }) : t('unbFreeAllDay')}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </StepCard>

        <div ref={timeRef} className="scroll-mt-4 space-y-3">
          <StepCard n={2} title={t('unbStepDate')} done={!!unit}>
            <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1">
              {days.map((d) => {
                const active = d.date === info.date
                return (
                  <button key={d.date} type="button" aria-pressed={active}
                    onClick={() => { setDate(d.date); setStart(null) }}
                    className={`shrink-0 w-[68px] py-2 rounded-xl ring-1 text-center transition ${
                      active ? 'bg-blue-600 text-white ring-blue-600' : 'bg-white text-gray-800 ring-gray-200'}`}>
                    <span className="block text-xs font-semibold">{d.top}</span>
                    <span className={`block text-[11px] ${active ? 'text-white/80' : 'text-gray-500'}`}>{d.bottom}</span>
                  </button>
                )
              })}
            </div>
          </StepCard>

          <StepCard n={3} title={t('unbStepDuration')} done={!!dur && !!unit}>
            {!product ? (
              <p className="text-sm text-gray-500">{t('unbPickUnitFirst')}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {product.durations.map((d) => (
                  <button key={d} type="button" className={chip(d === dur)} aria-pressed={d === dur}
                    onClick={() => { setDuration(d); setStart(null) }}>
                    <span className="block">{durationText(d)}</span>
                    <span className={`block text-[11px] font-normal ${d === dur ? 'text-white/80' : 'text-gray-500'}`}>
                      {formatCurrency(estimate(product, d))}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </StepCard>

          <StepCard n={4} title={t('unbStepTime')} done={chosenFree}>
            {!unit || !dur ? (
              <p className="text-sm text-gray-500">{t('unbPickUnitFirst')}</p>
            ) : query.isFetching && !query.isPlaceholderData ? (
              <div className="w-6 h-6 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
            ) : options.some((o) => o.state === 'free') ? (
              <>
                <SlotPicker options={options} selected={picked} onSelect={setStart} />
                <p className="text-xs text-gray-500">{t('unbTimeHint')}</p>
              </>
            ) : (
              <p className="text-sm text-gray-600 bg-amber-50 rounded-xl px-3 py-2">{t('unbNoSlot')}</p>
            )}
          </StepCard>
        </div>

        <div ref={detailsRef} className="scroll-mt-4">
          <StepCard n={5} title={t('unbStepDetails')}>
            {!chosenFree || !unit || !dur || !product ? (
              <p className="text-sm text-gray-500">{t('unbDetailsWait')}</p>
            ) : (
              <>
                <dl className="rounded-xl bg-blue-50/60 ring-1 ring-blue-100 px-3 py-2.5 text-sm space-y-1.5">
                  <Row label={t('unbSummaryUnit')} value={`${unit.name} · ${product.name}`} />
                  <Row label={t('unbSummaryWhen')} value={when} />
                  <Row label={t('unbSummaryDuration')} value={durationText(dur)} />
                  <Row label={t('unbSummaryEstimate')} value={formatCurrency(price)} strong />
                  {product.mode === 'METER' && <p className="text-[11px] text-gray-500 pt-0.5">{t('unbEstimateMeterHint')}</p>}
                </dl>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-gray-600">{t('unbName')}</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name"
                    required className={input} />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-gray-600">{t('unbPhone')}</span>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} inputMode="tel"
                    autoComplete="tel" placeholder="08…" required className={input} />
                  <span className="block text-[11px] text-gray-500">{t('unbPhoneHint')}</span>
                </label>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('unbNote')}
                  maxLength={300} rows={2} className={input} />

                {payable && (
                  <fieldset className="space-y-2">
                    <legend className="text-xs font-semibold text-gray-600 mb-1">{t('unbPayTitle')}</legend>
                    <PayOption checked={payNow} onSelect={() => setPayNow(true)} icon={<Loka.Qr size={18} />}
                      title={t('unbPayNow')} hint={t('unbPayNowHint')} />
                    <PayOption checked={!payNow} onSelect={() => setPayNow(false)} icon={<Loka.Store size={18} />}
                      title={t('unbPayLater')} hint={t('unbPayLaterHint')} />
                  </fieldset>
                )}

                {submitError && <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{submitError}</p>}
                <button type="submit" disabled={!canSubmit}
                  className="w-full py-3.5 rounded-2xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50 active:bg-blue-700">
                  {book.isPending ? t('unbSubmitting')
                    : payable && payNow ? t('unbSubmitPay', { amount: formatCurrency(price) }) : t('unbSubmit')}
                </button>
              </>
            )}
          </StepCard>
        </div>

        {info.contact_phone && (
          <a href={contactUrl(info.contact_phone, t('unbContactText', { store: info.business_name }))}
            target="_blank" rel="noreferrer"
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-sm font-semibold ring-1 ring-emerald-200">
            <Loka.Whatsapp size={16} /> {t('unbContact')}
          </a>
        )}
      </form>
      <PoweredByLoka />
    </div>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-gray-500 shrink-0">{label}</dt>
      <dd className={`text-right break-words ${strong ? 'font-semibold text-gray-900' : 'font-semibold text-gray-800'}`}>{value}</dd>
    </div>
  )
}

function PayOption({ checked, onSelect, icon, title, hint }: {
  checked: boolean; onSelect: () => void; icon: ReactNode; title: string; hint: string
}) {
  return (
    <button type="button" role="radio" aria-checked={checked} onClick={onSelect}
      className={`w-full text-left flex items-start gap-3 rounded-xl px-3 py-2.5 ring-1 transition ${
        checked ? 'bg-blue-50 ring-2 ring-blue-600' : 'bg-white ring-gray-200'}`}>
      <span className={`mt-0.5 ${checked ? 'text-blue-700' : 'text-gray-400'}`}>{icon}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-gray-900">{title}</span>
        <span className="block text-xs text-gray-500">{hint}</span>
      </span>
      <span className={`mt-1 w-4 h-4 shrink-0 rounded-full ring-2 flex items-center justify-center ${
        checked ? 'ring-blue-600 bg-blue-600' : 'ring-gray-300'}`}>
        {checked && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
      </span>
    </button>
  )
}
