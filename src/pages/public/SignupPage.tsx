import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import QRCode from 'qrcode'
import * as Loka from '@/components/icons/loka'
import { PublicHeader, IconTile, PoweredByLoka } from './PublicChrome'
import { usePublicLocale } from './publicLocale'
import {
  claimSignupRenewal, claimSignupTransfer, getSignupInfo, getSignupRenewal, submitSignup,
  type SignupBankAccount, type SignupInfo, type SignupRenewal, type SignupTransfer,
} from '@/api/public'
import { t } from '@/lib/i18n'
import { formatMoney } from '@/lib/money'
import { displayedText as titleCase } from '@/lib/textCase'
import { publicErrorText } from './publicErrors'

/**
 * Daftar & Info Harga — QR toko yang sama dengan cek saldo, untuk usaha
 * bermember (gym, kolam & kursus renang).
 *
 * Bertahap: ① data siswa & orang tua → ② paket (katalog bergambar) dan
 * coach → ③ ringkasan & cara bayar (QRIS / transfer bank) → ④ kirim bukti
 * ke WhatsApp Admin. Pendaftaran baru dikirim di langkah ③, jadi data yang
 * setengah jalan tidak membuat pelanggan.
 *
 * QRIS: tagihan sama dengan perpanjangan dari halaman member (lunas
 * otomatis, atau menunggu dicek kasir setelah "sudah bayar"). Transfer:
 * notanya baru dibuat saat "sudah transfer" lalu menunggu dicek kasir. Chat
 * WhatsApp hanya dibuka oleh ketukan — pindah halaman sendiri menghilangkan
 * QR/rekening dan diblokir sebagian browser di dalam aplikasi.
 */
export default function SignupPage() {
  usePublicLocale()
  const { token = '' } = useParams()
  const info = useQuery({
    queryKey: ['signup-info', token],
    queryFn: async () => (await getSignupInfo(token)).data.data,
    enabled: !!token,
    retry: false,
  })

  if (info.isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
      </div>
    )
  }
  if (info.isError || !info.data) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-gray-100 text-gray-500 flex items-center justify-center mb-4">
          <Loka.MemberCard size={30} accentOpacity={0} />
        </div>
        <p className="text-sm text-gray-600">{t('signupInvalid')}</p>
      </div>
    )
  }
  return <SignupContent token={token} info={info.data} />
}

function planMeta(p: { membership_days: number; membership_visits: number }) {
  return [
    t('signupDays', { days: p.membership_days }),
    p.membership_visits > 0 ? t('signupVisits', { visits: p.membership_visits }) : t('signupUnlimited'),
  ].join(' · ')
}

/** Nomor dalam bentuk wa.me (62…), atau null bila tak terpakai. */
function waNumber(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '')
  if (!digits) return null
  const n = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('62') ? digits : `62${digits}`
  return n.length >= 11 && n.length <= 15 ? n : null
}

/** Foto paket, atau ikon kartu member di atas gradasi bila tanpa foto. */
/** Foto coach (persegi) agar orang tua mengenali coach-nya; inisial nama bila
 * pemilik belum memasang foto. */
function CoachPhoto({ coach }: { coach: { name: string; photo_url?: string | null } }) {
  if (coach.photo_url) {
    return <img src={coach.photo_url} alt="" loading="lazy" data-coach-photo
      className="w-full aspect-square rounded-lg object-cover bg-gray-100" />
  }
  const initials = titleCase(coach.name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('')
  return (
    <span aria-hidden data-coach-initials
      className="w-full aspect-square rounded-lg bg-blue-50 text-blue-700 grid place-items-center text-2xl font-semibold">
      {initials}
    </span>
  )
}

function PlanImage({ plan, className, icon }: { plan: { image_url?: string | null }; className: string; icon: number }) {
  return plan.image_url
    ? <img src={plan.image_url} alt="" loading="lazy" className={`${className} object-cover bg-gray-100`} />
    : (
      <span className={`${className} bg-gradient-to-br from-blue-50 to-blue-100/80 text-blue-600 flex items-center justify-center`}>
        <Loka.MemberCard size={icon} />
      </span>
    )
}

const waUrl = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`

/** Data untuk menyusun pesan WhatsApp ke admin setelah mendaftar. */
interface WaContext {
  number: string
  business: string
  name: string
  phone: string
  parent_name: string
  birth_date: string
  notes: string
  coach: string
}

/** yyyy-mm-dd → dd/mm/yyyy. */
const dmy = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${d}/${m}/${y}` : iso
}

/**
 * Pesan ke admin: pembuka, data pendaftaran (hanya yang diisi), paket,
 * coach, dan penutup — admin bisa langsung mencocokkan bukti dengan muridnya.
 */
function waMessage(wa: WaContext, head: string, close: string, plan?: { name: string; amount: number }) {
  const line = (label: string, value: string) => (value.trim() ? `${label}: ${value.trim()}` : null)
  return [
    head,
    '',
    line(t('signupWaName'), wa.name),
    line(t('signupWaPhone'), wa.phone),
    line(t('signupWaParent'), wa.parent_name),
    line(t('signupWaBirth'), wa.birth_date ? dmy(wa.birth_date) : ''),
    plan ? line(t('signupWaPlan'), `${titleCase(plan.name)} (${formatMoney(plan.amount)})`) : null,
    line(t('signupWaCoach'), wa.coach),
    line(t('signupWaNotes'), wa.notes),
    '',
    close,
  ].filter((l) => l !== null).join('\n')
}

/**
 * Langkah pendaftaran: 1 data, 2 paket, 3 bayar, 4 kirim bukti; `at` =
 * langkah yang sedang berjalan (5 = selesai).
 */
function SignupSteps({ at }: { at: 1 | 2 | 3 | 4 | 5 }) {
  const steps = [t('signupStepData'), t('signupStepPlan'), t('signupStepPay'), t('signupStepProof')]
  return (
    <ol data-signup-steps={at} className="flex items-start gap-1 text-left">
      {steps.map((label, i) => {
        const n = i + 1
        const done = n < at
        const active = n === at
        return (
          <li key={label} data-step-state={done ? 'done' : active ? 'active' : 'todo'}
            className="flex-1 min-w-0 flex flex-col items-center gap-1 text-center">
            <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
              done ? 'bg-green-600 text-white' : active ? 'bg-blue-600 text-white ring-4 ring-blue-100' : 'bg-gray-100 text-gray-400'}`}>
              {done ? <Loka.Check size={14} /> : n === 4 ? <Loka.Whatsapp size={14} /> : n}
            </span>
            <span className={`text-[11px] leading-tight ${active ? 'font-semibold text-gray-900' : done ? 'text-green-700' : 'text-gray-500'}`}>
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function WaButton({ href, label, primary }: { href: string; label: string; primary?: boolean }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className={primary
        ? 'w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold'
        : 'w-full flex items-center justify-center gap-1.5 py-1 text-xs font-semibold text-green-700'}>
      <Loka.Whatsapp size={primary ? 18 : 14} />
      {label}
    </a>
  )
}

const card = 'rounded-2xl bg-white shadow-sm ring-1 ring-gray-200/70 p-4'
const sheetCard = 'rounded-2xl bg-white shadow-sm ring-1 ring-gray-200/70 overflow-hidden'
const primaryBtn = 'w-full py-3 rounded-xl bg-blue-600 text-white text-sm font-bold disabled:opacity-50'
const backBtn = 'shrink-0 flex items-center justify-center gap-1 px-4 py-3 rounded-xl bg-white ring-1 ring-gray-200 text-sm font-semibold text-gray-700'

type Step = 'data' | 'plan' | 'pay'
type PayWith = 'qris' | 'transfer'

function SignupContent({ token, info }: { token: string; info: SignupInfo }) {
  const [form, setForm] = useState({
    name: '', phone: '', parent_name: '', birth_date: '', notes: '', product_id: '', coach_id: '',
  })
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }))
  const [step, setStep] = useState<Step>('data')
  const [detailId, setDetailId] = useState('')
  const wa = waNumber(info.contact_whatsapp) ?? waNumber(info.phone)
  const coaches = info.coaches ?? []
  const account = info.transfer ?? null
  // Transfer selalu bisa bila ada rekening atau WhatsApp untuk menanyakannya.
  const payOptions: PayWith[] = [
    ...(info.qris_available !== false ? ['qris' as const] : []),
    ...(account || wa ? ['transfer' as const] : []),
  ]
  const [payWith, setPayWith] = useState<PayWith | ''>(payOptions.length === 1 ? payOptions[0] : '')
  const hasPlans = info.plans.length > 0
  const chosen = info.plans.find((p) => p.id === form.product_id)
  const coach = coaches.find((c) => c.id === form.coach_id)
  const detail = step === 'plan' ? info.plans.find((p) => p.id === detailId) : undefined

  const signup = useMutation({
    mutationFn: async (withPlan: boolean) => (await submitSignup(token, {
      name: form.name.trim(),
      phone: form.phone.trim(),
      parent_name: form.parent_name.trim() || undefined,
      birth_date: form.birth_date || undefined,
      notes: form.notes.trim() || undefined,
      product_id: withPlan ? form.product_id || undefined : undefined,
      coach_id: withPlan ? form.coach_id || undefined : undefined,
      pay_with: withPlan && payWith ? payWith : undefined,
    })).data.data,
  })

  const prices = useMemo(() => {
    const groups = new Map<string, { name: string; price: number }[]>()
    for (const p of info.prices) {
      const key = p.category || t('signupPrices')
      groups.set(key, [...(groups.get(key) ?? []), p])
    }
    return [...groups.entries()]
  }, [info.prices])

  // Pindah langkah: mulai dari atas halaman (di HP katalog panjang).
  useEffect(() => { window.scrollTo?.({ top: 0 }) }, [step, detailId, form.product_id])

  const header = (
    <PublicHeader logo={info.logo_url} name={titleCase(info.business_name)} motif={Loka.MemberCard}
      subtitle={info.address || null} />
  )

  if (signup.data) {
    const waCtx: WaContext | null = wa
      ? { number: wa, business: titleCase(info.business_name), name: form.name.trim(), phone: form.phone.trim(),
          parent_name: form.parent_name, birth_date: form.birth_date, notes: form.notes,
          coach: coach ? titleCase(coach.name) : '' }
      : null
    const res = signup.data
    return (
      <div className="min-h-screen bg-gray-50 pb-10">
        {header}
        <div className="relative max-w-md mx-auto px-4 -mt-5 space-y-4">
          <div className={`${card} space-y-3 text-center`}>
            <div className="mx-auto w-12 h-12 rounded-full bg-green-50 text-green-600 flex items-center justify-center">
              <Loka.CheckCircle size={26} />
            </div>
            <h1 className="text-base font-semibold text-gray-900">{t('signupDone')}</h1>
            {res.renewal ? (
              <SignupPayment memberToken={res.member_token} initial={res.renewal} wa={waCtx} />
            ) : res.transfer ? (
              <TransferPayment memberToken={res.member_token} transfer={res.transfer} account={account} wa={waCtx} />
            ) : (
              <>
                {res.payment_note && <p className="text-sm text-amber-700">{res.payment_note}</p>}
                {chosen && waCtx ? (
                  <>
                    <SignupSteps at={3} />
                    <p className="text-sm text-gray-600">{t('signupAskPayHint')}</p>
                    <WaButton primary label={t('signupAskPayWa')} href={waUrl(waCtx.number, waMessage(waCtx,
                      t('signupWaAskPayHead', { business: waCtx.business }), t('signupWaAskPayClose'),
                      { name: chosen.name, amount: chosen.price }))} />
                  </>
                ) : (
                  <p className="text-sm text-gray-600">{t('signupDoneNoPay')}</p>
                )}
              </>
            )}
            <a href={res.member_url}
              className="block w-full py-2.5 rounded-xl bg-white ring-1 ring-blue-200 text-blue-700 text-sm font-semibold">
              {t('signupOpenMember')}
            </a>
          </div>
          <SignupQrPair name={form.name.trim()} business={titleCase(info.business_name)}
            cardQr={res.card_qr} memberUrl={res.member_url} />
        </div>
        <PoweredByLoka />
      </div>
    )
  }

  const dataValid = form.name.trim().length >= 2 && form.phone.replace(/\D/g, '').length >= 9
  const planValid = !!chosen && (coaches.length === 0 || !!coach)
  const input = 'w-full px-3 py-2.5 text-sm bg-gray-50 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500'
  const label = 'block text-xs font-semibold text-gray-500'
  const error = signup.isError && <p className="text-sm text-red-600">{publicErrorText(signup.error, 'signupFailed')}</p>
  const stepAt = step === 'data' ? 1 : step === 'plan' ? 2 : 3

  let body: ReactNode
  if (step === 'data') {
    const next = (e: FormEvent) => {
      e.preventDefault()
      if (!dataValid || signup.isPending) return
      // Tanpa paket yang dijual online: cukup terdaftar, bayar di kasir.
      if (hasPlans) setStep('plan')
      else signup.mutate(false)
    }
    body = (
      <form onSubmit={next} className={`${card} space-y-3`}>
        <div className="flex items-start gap-3 pb-1">
          <IconTile icon={Loka.UserAdd} size="sm" />
          <div>
            <h1 className="text-base font-semibold text-gray-900">{t('signupFormTitle')}</h1>
            <p className="text-sm text-gray-600 mt-0.5">{t('signupFormIntro')}</p>
          </div>
        </div>
        <div className="space-y-1">
          <label htmlFor="su-name" className={label}>{t('signupName')}</label>
          <input id="su-name" value={form.name} onChange={(e) => set('name')(e.target.value)} maxLength={80}
            autoComplete="name" className={input} />
        </div>
        <div className="space-y-1">
          <label htmlFor="su-phone" className={label}>{t('signupPhone')}</label>
          <input id="su-phone" value={form.phone} onChange={(e) => set('phone')(e.target.value)} maxLength={20}
            inputMode="tel" autoComplete="tel" placeholder="0812…" className={input} />
        </div>
        <div className="space-y-1">
          <label htmlFor="su-parent" className={label}>{t('signupParent')}</label>
          <input id="su-parent" value={form.parent_name} onChange={(e) => set('parent_name')(e.target.value)}
            maxLength={80} className={input} />
        </div>
        <div className="space-y-1">
          <label htmlFor="su-birth" className={label}>{t('signupBirth')}</label>
          <input id="su-birth" type="date" value={form.birth_date} onChange={(e) => set('birth_date')(e.target.value)}
            className={input} />
        </div>
        <div className="space-y-1">
          <label htmlFor="su-notes" className={label}>{t('signupNotes')}</label>
          <textarea id="su-notes" value={form.notes} onChange={(e) => set('notes')(e.target.value)} maxLength={300}
            rows={2} className={input} />
        </div>
        {!hasPlans && error}
        <button type="submit" disabled={!dataValid || signup.isPending} className={primaryBtn}>
          {signup.isPending ? t('signupSending') : hasPlans ? t('signupNext') : t('signupSubmit')}
        </button>
      </form>
    )
  } else if (step === 'plan' && detail) {
    // Detail paket sebagai halaman sendiri: gambar besar dan deskripsi
    // lengkap. Dulu deskripsi dibuka di dalam baris katalog, jadi daftar
    // memanjang dan paket lain terdorong jauh ke bawah.
    body = (
      <section className={sheetCard} data-plan-detail={detail.id}>
        <PlanImage plan={detail} className="w-full aspect-[4/3]" icon={48} />
        <div className="p-4 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900 leading-snug">{titleCase(detail.name)}</h2>
            <p className="text-xs text-gray-500 mt-0.5">{planMeta(detail)}</p>
            <p className="mt-2 text-lg font-bold text-blue-700 tabular-nums">{formatMoney(detail.price)}</p>
          </div>
          {detail.description && (
            <p data-plan-description className="pt-3 border-t border-gray-100 text-sm text-gray-700 whitespace-pre-line">
              {detail.description}
            </p>
          )}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setDetailId('')} className={backBtn}>
              <Loka.ChevronLeft size={16} />{t('signupBack')}
            </button>
            <button type="button" data-plan-choose
              onClick={() => { set('product_id')(detail.id); setDetailId('') }} className={primaryBtn}>
              {t('signupChoosePlan')}
            </button>
          </div>
        </div>
      </section>
    )
  } else if (step === 'plan') {
    body = (
      <div className="space-y-4">
        {chosen ? (
          <section className={card} data-plan-chosen={chosen.id}>
            <h2 className="text-sm font-semibold text-gray-900 mb-3">{t('signupPlanChosen')}</h2>
            <div className="flex items-start gap-3">
              <button type="button" onClick={() => setDetailId(chosen.id)} className="flex-1 min-w-0 flex gap-3 text-left">
                <PlanImage plan={chosen} className="shrink-0 w-16 h-16 rounded-xl" icon={30} />
                <span className="min-w-0 flex flex-col">
                  <span className="text-sm font-semibold text-gray-900 leading-snug">{titleCase(chosen.name)}</span>
                  <span className="text-[11px] text-gray-500 mt-0.5">{planMeta(chosen)}</span>
                  <span className="mt-1 text-sm font-bold text-blue-700 tabular-nums">{formatMoney(chosen.price)}</span>
                </span>
              </button>
              <button type="button" data-plan-change onClick={() => set('product_id')('')}
                className="shrink-0 px-3 py-1.5 rounded-lg ring-1 ring-gray-200 text-xs font-semibold text-blue-700">
                {t('signupChangePlan')}
              </button>
            </div>
          </section>
        ) : (
          <section className={card}>
            <h2 className="text-sm font-semibold text-gray-900">{t('signupPlans')}</h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-3">{t('signupPlansHint')}</p>
            {/* Katalog petak dua kolom seperti etalase produk; ketuk untuk
                membuka detailnya. Paket tanpa foto memakai ikon di atas
                gradasi, bukan kotak kosong. */}
            <ul className="grid grid-cols-2 gap-3">
              {info.plans.map((p) => (
                <li key={p.id}>
                  <button type="button" data-plan-card={p.id} onClick={() => setDetailId(p.id)}
                    className="w-full h-full flex flex-col text-left rounded-2xl bg-white ring-1 ring-gray-200/70 hover:ring-gray-300 overflow-hidden transition">
                    <PlanImage plan={p} className="w-full aspect-square" icon={36} />
                    <span className="flex-1 flex flex-col p-2.5">
                      <span className="text-sm font-semibold text-gray-900 leading-snug line-clamp-2">{titleCase(p.name)}</span>
                      <span className="text-[11px] text-gray-500 mt-0.5">{planMeta(p)}</span>
                      <span className="mt-auto pt-1.5 text-sm font-bold text-blue-700 tabular-nums">{formatMoney(p.price)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {chosen && coaches.length > 0 && (
          <section className={card} data-coach-section>
            <h2 className="text-sm font-semibold text-gray-900">{t('signupCoachTitle')}</h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-3">{t('signupCoachHint')}</p>
            <ul className="grid grid-cols-2 gap-2">
              {coaches.map((c) => {
                const picked = form.coach_id === c.id
                return (
                  <li key={c.id}>
                    <button type="button" data-coach={c.id} aria-pressed={picked} onClick={() => set('coach_id')(c.id)}
                      className={`w-full flex flex-col items-stretch gap-2 p-2 rounded-xl text-left text-sm ring-1 transition ${
                        picked ? 'ring-2 ring-blue-600 bg-blue-50 font-semibold text-blue-800' : 'ring-gray-200 text-gray-800'}`}>
                      <CoachPhoto coach={c} />
                      <span className="flex items-center gap-1.5 min-w-0 px-1">
                        {picked ? <Loka.UserCheck size={16} className="shrink-0" /> : <Loka.User size={16} className="shrink-0 text-gray-400" />}
                        <span className="min-w-0 truncate">{titleCase(c.name)}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {!chosen && prices.map(([category, items]) => (
          <section key={category} className={card}>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">{titleCase(category)}</h2>
            <ul className="space-y-1.5">
              {items.map((p) => (
                <li key={p.name} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-gray-700">{titleCase(p.name)}</span>
                  <span className="font-semibold text-gray-900 tabular-nums">{formatMoney(p.price)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <div className="space-y-2">
          <div className="flex gap-2">
            <button type="button" onClick={() => setStep('data')} className={backBtn}>
              <Loka.ChevronLeft size={16} />{t('signupBack')}
            </button>
            <button type="button" disabled={!planValid} onClick={() => setStep('pay')} className={primaryBtn}>
              {chosen && coaches.length > 0 && !coach ? t('signupPickCoachFirst') : t('signupNext')}
            </button>
          </div>
          {error}
          <button type="button" disabled={signup.isPending}
            onClick={() => { setForm((f) => ({ ...f, product_id: '', coach_id: '' })); signup.mutate(false) }}
            className="w-full py-1 text-xs font-semibold text-gray-500 underline">
            {t('signupSkipPlan')}
          </button>
        </div>
      </div>
    )
  } else {
    const row = (k: string, v: string) => v.trim() && (
      <div className="flex justify-between gap-3 text-sm" key={k}>
        <dt className="text-gray-500">{k}</dt>
        <dd className="text-right font-medium text-gray-900 min-w-0 break-words">{v}</dd>
      </div>
    )
    body = (
      <div className="space-y-4">
        <section className={card} data-summary>
          <h2 className="text-sm font-semibold text-gray-900 mb-3">{t('signupSummaryTitle')}</h2>
          <dl className="space-y-1.5">
            {row(t('signupWaName'), form.name)}
            {row(t('signupWaParent'), form.parent_name)}
            {row(t('signupWaPhone'), form.phone)}
            {row(t('signupWaPlan'), chosen ? titleCase(chosen.name) : '')}
            {row(t('signupWaCoach'), coach ? titleCase(coach.name) : '')}
          </dl>
          {chosen && (
            <div className="mt-3 pt-3 border-t border-gray-100 flex justify-between items-baseline">
              <span className="text-sm font-semibold text-gray-900">{t('signupTotal')}</span>
              <span className="text-lg font-bold text-blue-700 tabular-nums">{formatMoney(chosen.price)}</span>
            </div>
          )}
        </section>

        <section className={card}>
          <h2 className="text-sm font-semibold text-gray-900 mb-3">{t('signupPayMethod')}</h2>
          <div className="space-y-2">
            {payOptions.map((m) => {
              const picked = payWith === m
              return (
                <button key={m} type="button" data-pay-with={m} aria-pressed={picked} onClick={() => setPayWith(m)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl text-left ring-1 transition ${
                    picked ? 'ring-2 ring-blue-600 bg-blue-50' : 'ring-gray-200'}`}>
                  <IconTile icon={m === 'qris' ? Loka.Qr : Loka.Bank} size="sm" tone={picked ? 'blue' : 'gray'} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-gray-900">{m === 'qris' ? t('signupPayQris') : t('signupPayTransfer')}</span>
                    <span className="block text-xs text-gray-500">{m === 'qris' ? t('signupPayQrisHint') : t('signupPayTransferHint')}</span>
                  </span>
                </button>
              )
            })}
          </div>
          {wa && <p className="text-[11px] text-gray-500 mt-3">{t('signupStepsHint')}</p>}
        </section>

        {error}
        <div className="flex gap-2">
          <button type="button" onClick={() => setStep('plan')} className={backBtn}>
            <Loka.ChevronLeft size={16} />{t('signupBack')}
          </button>
          <button type="button" disabled={!payWith || signup.isPending} onClick={() => signup.mutate(true)} className={primaryBtn}>
            {signup.isPending ? t('signupSending') : t('signupSubmitPay')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      {header}
      <div className="relative max-w-md mx-auto px-4 -mt-5 space-y-4">
        {hasPlans && (
          <div className={`${card} py-3`}>
            <SignupSteps at={stepAt} />
          </div>
        )}
        {body}
        {wa && (
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 text-xs text-green-700 font-semibold">
            <Loka.Whatsapp size={14} />{info.phone || `+${wa}`}
          </a>
        )}
      </div>
      <PoweredByLoka />
    </div>
  )
}

function useQrImage(payload: string | undefined) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    if (!payload) return
    let alive = true
    QRCode.toDataURL(payload, { margin: 1, width: 320 }).then((s) => { if (alive) setSrc(s) }).catch(() => {})
    return () => { alive = false }
  }, [payload])
  return src
}

/**
 * Dua QR setelah mendaftar: ① kartu absen — kode kartu tetap, dicetak dan
 * dipindai coach setiap latihan; ② data siswa — halaman member (paket, coach,
 * absensi, jadwal kelas, catatan latihan dari coach) untuk orang tua.
 */
function SignupQrPair({ name, business, cardQr, memberUrl }: {
  name: string; business: string; cardQr?: string; memberUrl: string
}) {
  const cardImg = useQrImage(cardQr)
  const pageImg = useQrImage(memberUrl)
  const tile = (key: string, title: string, hint: string, src: string | null) => (
    <div data-signup-qr={key} className="flex-1 min-w-0 rounded-xl ring-1 ring-gray-200 p-3 text-center bg-white">
      <p className="text-xs font-bold text-gray-900">{title}</p>
      {src && <img src={src} alt={title} className="mx-auto mt-2 w-full max-w-[9rem] aspect-square" />}
      <p className="mt-2 text-[11px] leading-snug text-gray-500">{hint}</p>
    </div>
  )
  return (
    <section className={`${card} space-y-3`} data-print-area>
      <div className="text-center">
        <h2 className="text-sm font-semibold text-gray-900">{t('signupQrTitle')}</h2>
        <p className="text-xs text-gray-500 mt-0.5">{t('signupQrIntro')}</p>
        <p className="hidden print:block mt-1 text-sm font-semibold">{name} · {business}</p>
      </div>
      <div className="flex gap-3">
        {cardQr && tile('card', t('signupQrCard'), t('signupQrCardHint'), cardImg)}
        {tile('member', t('signupQrMember'), t('signupQrMemberHint'), pageImg)}
      </div>
      <button type="button" onClick={() => window.print()}
        className="print:hidden w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white ring-1 ring-gray-200 text-sm font-semibold text-gray-700">
        <Loka.Printer size={16} />{t('signupQrPrint')}
      </button>
    </section>
  )
}

/**
 * Tagihan QRIS paket: dipantau sampai lunas, atau ditandai sudah bayar.
 * Dengan WhatsApp admin: "sudah bayar" sekaligus membuka chat admin untuk
 * mengirim bukti.
 */
function SignupPayment({ memberToken, initial, wa }: { memberToken: string; initial: SignupRenewal; wa: WaContext | null }) {
  const [qr, setQr] = useState<string | null>(initial.qris_image_url ?? null)
  useEffect(() => {
    if (!qr && initial.qris_payload) {
      QRCode.toDataURL(initial.qris_payload, { margin: 1, width: 240 }).then(setQr).catch(() => setQr(null))
    }
  }, [qr, initial.qris_payload])

  const status = useQuery({
    queryKey: ['signup-renewal', initial.order_id],
    queryFn: async () => (await getSignupRenewal(memberToken, initial.order_id)).data.data,
    initialData: initial,
    refetchInterval: (q) => (q.state.data?.status === 'pending' || q.state.data?.status === 'claimed' ? 5000 : false),
  })
  const claim = useMutation({
    mutationFn: async () => (await claimSignupRenewal(memberToken, initial.order_id)).data.data,
    onSuccess: () => status.refetch(),
  })
  const s = status.data?.status ?? initial.status
  const plan = { name: initial.plan_name, amount: initial.amount }
  const paidWa = wa
    ? waUrl(wa.number, waMessage(wa, t('signupWaPaidHead', { business: wa.business }), t('signupWaProofNote'), plan))
    : null

  if (s === 'paid') {
    return (
      <div className="space-y-3">
        {wa && <SignupSteps at={5} />}
        <p className="text-sm font-semibold text-green-700">{t('signupPaid')}</p>
      </div>
    )
  }
  if (s === 'claimed') {
    return (
      <div className="space-y-3">
        {paidWa && <SignupSteps at={4} />}
        <p className="text-sm text-gray-600">{t('signupClaimed')}</p>
        {paidWa && (
          <>
            <p className="text-xs text-gray-500">{t('signupProofHint')}</p>
            <WaButton primary href={paidWa} label={t('signupWaConfirm')} />
          </>
        )}
      </div>
    )
  }
  return (
    <div className="space-y-3">
      {paidWa && initial.mode === 'manual' && <SignupSteps at={3} />}
      <p className="text-sm font-semibold text-gray-900">
        {t('signupPayTitle', { plan: titleCase(initial.plan_name) })} · {formatMoney(initial.amount)}
      </p>
      {qr && <img src={qr} alt="QRIS" className="mx-auto w-60 h-60 rounded-xl ring-1 ring-gray-200" />}
      <p className="text-xs text-gray-500">{t('signupPayHint')}</p>
      {initial.mode === 'manual' && (
        <button type="button" disabled={claim.isPending}
          onClick={() => {
            claim.mutate()
            // Dibuka di dalam ketukan supaya tidak dicegat pemblokir pop-up.
            if (paidWa) window.open(paidWa, '_blank', 'noopener,noreferrer')
          }}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50">
          {paidWa && <Loka.Whatsapp size={18} />}
          {paidWa ? t('signupClaimWa') : t('signupClaim')}
        </button>
      )}
    </div>
  )
}

/**
 * Transfer bank: rekening toko (atau minta lewat WhatsApp), lalu "sudah
 * transfer" membuat nota yang menunggu dicek admin dan membuka chat untuk
 * mengirim bukti.
 */
function TransferPayment({ memberToken, transfer, account, wa }: {
  memberToken: string; transfer: SignupTransfer; account: SignupBankAccount | null; wa: WaContext | null
}) {
  const [copied, setCopied] = useState(false)
  const claim = useMutation({
    mutationFn: async () => (await claimSignupTransfer(memberToken, transfer.product_id)).data.data,
  })
  const orderId = claim.data?.order_id
  const status = useQuery({
    queryKey: ['signup-renewal', orderId],
    queryFn: async () => (await getSignupRenewal(memberToken, orderId!)).data.data,
    enabled: !!orderId,
    initialData: claim.data,
    refetchInterval: (q) => (q.state.data?.status === 'claimed' ? 5000 : false),
  })
  const plan = { name: transfer.plan_name, amount: transfer.amount }
  const paidWa = wa
    ? waUrl(wa.number, waMessage(wa, t('signupWaPaidHead', { business: wa.business }), t('signupWaProofNote'), plan))
    : null
  const askWa = wa
    ? waUrl(wa.number, waMessage(wa, t('signupWaTransferHead', { business: wa.business }), t('signupWaTransferClose'), plan))
    : null
  const s = status.data?.status ?? claim.data?.status

  if (s === 'paid') {
    return (
      <div className="space-y-3">
        {wa && <SignupSteps at={5} />}
        <p className="text-sm font-semibold text-green-700">{t('signupPaid')}</p>
      </div>
    )
  }
  if (s === 'claimed') {
    return (
      <div className="space-y-3" data-transfer-claimed>
        {paidWa && <SignupSteps at={4} />}
        <p className="text-sm text-gray-600">{t('signupClaimed')}</p>
        {paidWa && (
          <>
            <p className="text-xs text-gray-500">{t('signupProofHint')}</p>
            <WaButton primary href={paidWa} label={t('signupWaConfirm')} />
          </>
        )}
      </div>
    )
  }
  const copy = () => {
    if (!account) return
    void navigator.clipboard?.writeText(account.account_number.replace(/\s/g, ''))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="space-y-3 text-left">
      {wa && <SignupSteps at={3} />}
      <div className="rounded-xl bg-blue-50/60 ring-1 ring-blue-100 p-3 space-y-1">
        <p className="text-xs text-gray-600">{t('signupTransferTitle', { plan: titleCase(transfer.plan_name) })}</p>
        <p className="text-2xl font-bold text-blue-700 tabular-nums" data-transfer-amount>{formatMoney(transfer.amount)}</p>
        {account ? (
          <div className="pt-2 space-y-0.5" data-transfer-account>
            <p className="text-xs text-gray-500">{account.bank_name}</p>
            <div className="flex items-center justify-between gap-2">
              <p className="text-base font-semibold text-gray-900 tabular-nums tracking-wide">{account.account_number}</p>
              <button type="button" onClick={copy}
                className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white ring-1 ring-blue-200 text-xs font-semibold text-blue-700">
                {copied ? <Loka.Check size={14} /> : <Loka.Copy size={14} />}{copied ? t('signupCopied') : t('signupCopy')}
              </button>
            </div>
            {account.account_holder && <p className="text-xs text-gray-600">{t('signupAccountHolder', { name: account.account_holder })}</p>}
          </div>
        ) : (
          <p className="pt-1 text-xs text-gray-600">{t('signupTransferNoAccount')}</p>
        )}
      </div>
      {!account && askWa && <WaButton href={askWa} label={t('signupTransferAsk')} />}
      {claim.isError && <p className="text-sm text-red-600">{publicErrorText(claim.error, 'signupFailed')}</p>}
      <button type="button" disabled={claim.isPending}
        onClick={() => {
          claim.mutate()
          // Dibuka di dalam ketukan supaya tidak dicegat pemblokir pop-up.
          if (paidWa) window.open(paidWa, '_blank', 'noopener,noreferrer')
        }}
        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold disabled:opacity-50">
        {paidWa && <Loka.Whatsapp size={18} />}
        {paidWa ? t('signupTransferClaimWa') : t('signupTransferClaim')}
      </button>
    </div>
  )
}
