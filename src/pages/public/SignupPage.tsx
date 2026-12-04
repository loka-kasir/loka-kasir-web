import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import QRCode from 'qrcode'
import * as Loka from '@/components/icons/loka'
import { PublicHeader, IconTile, PoweredByLoka } from './PublicChrome'
import {
  claimSignupRenewal, getSignupInfo, getSignupRenewal, submitSignup,
  type SignupInfo, type SignupRenewal,
} from '@/api/public'
import { t } from '@/lib/i18n'
import { formatMoney } from '@/lib/money'
import { displayedText as titleCase } from '@/lib/textCase'
import { publicErrorText } from './publicErrors'

/**
 * Daftar & Info Harga — QR toko yang sama dengan cek saldo, untuk usaha
 * bermember (gym, kolam & kursus renang).
 *
 * Pengunjung melihat paket dan harga tiket tanpa mendaftar. Pendaftaran
 * membuat pelanggan BARU beserta halaman membernya; bila paket dipilih,
 * tagihan QRIS-nya sama dengan perpanjangan dari halaman member (lunas
 * otomatis, atau menunggu dicek kasir setelah "Saya sudah bayar").
 *
 * Paket tampil sebagai katalog bergambar (gambar produk). Konfirmasi bayar
 * dan transfer bank lewat WhatsApp admin: halaman hanya menyusun pesannya —
 * paket tetap aktif setelah kasir mengonfirmasi di aplikasi.
 */
export default function SignupPage() {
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

const waUrl = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`

/** Data untuk menyusun pesan WhatsApp ke admin setelah mendaftar. */
interface WaContext {
  number: string
  business: string
  name: string
  phone: string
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

function SignupContent({ token, info }: { token: string; info: SignupInfo }) {
  const [form, setForm] = useState({ name: '', phone: '', parent_name: '', birth_date: '', notes: '', product_id: '' })
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }))
  const formRef = useRef<HTMLFormElement>(null)
  // Memilih paket di katalog langsung membawa ke formulir (di HP letaknya
  // di bawah katalog).
  const pickPlan = (id: string) => {
    const next = form.product_id === id ? '' : id
    set('product_id')(next)
    if (next) formRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }
  const wa = waNumber(info.contact_whatsapp) ?? waNumber(info.phone)

  const signup = useMutation({
    mutationFn: async () => (await submitSignup(token, {
      name: form.name.trim(),
      phone: form.phone.trim(),
      parent_name: form.parent_name.trim() || undefined,
      birth_date: form.birth_date || undefined,
      notes: form.notes.trim() || undefined,
      product_id: form.product_id || undefined,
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

  const header = (
    <PublicHeader logo={info.logo_url} name={titleCase(info.business_name)} motif={Loka.MemberCard}
      subtitle={info.address || null} />
  )

  if (signup.data) {
    const waCtx: WaContext | null = wa
      ? { number: wa, business: titleCase(info.business_name), name: form.name.trim(), phone: form.phone.trim() }
      : null
    const chosen = info.plans.find((p) => p.id === form.product_id)
    return (
      <div className="min-h-screen bg-gray-50 pb-10">
        {header}
        <div className="relative max-w-md mx-auto px-4 -mt-5 space-y-4">
          <div className="rounded-2xl bg-white shadow-sm ring-1 ring-gray-200/70 p-4 space-y-3 text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-green-50 text-green-600 flex items-center justify-center">
              <Loka.CheckCircle size={26} />
            </div>
            <h1 className="text-base font-semibold text-gray-900">{t('signupDone')}</h1>
            {signup.data.renewal
              ? <SignupPayment memberToken={signup.data.member_token} initial={signup.data.renewal} wa={waCtx} />
              : (
                <>
                  {signup.data.payment_note && <p className="text-sm text-amber-700">{signup.data.payment_note}</p>}
                  <p className="text-sm text-gray-600">{t('signupDoneNoPay')}</p>
                  {/* Paket dipilih tapi QRIS belum bisa: tawarkan transfer lewat admin. */}
                  {waCtx && chosen && (
                    <WaButton primary label={t('signupTransferAsk')} href={waUrl(waCtx.number, t('signupWaTransferText', {
                      business: waCtx.business, name: waCtx.name, phone: waCtx.phone,
                      plan: titleCase(chosen.name), amount: formatMoney(chosen.price),
                    }))} />
                  )}
                </>
              )}
            <a href={signup.data.member_url}
              className="block w-full py-2.5 rounded-xl bg-white ring-1 ring-blue-200 text-blue-700 text-sm font-semibold">
              {t('signupOpenMember')}
            </a>
          </div>
        </div>
        <PoweredByLoka />
      </div>
    )
  }

  const canSubmit = form.name.trim().length >= 2 && form.phone.replace(/\D/g, '').length >= 9 && !signup.isPending
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (canSubmit) signup.mutate()
  }
  const input = 'w-full px-3 py-2.5 text-sm bg-gray-50 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500'
  const label = 'block text-xs font-semibold text-gray-500'

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      {header}
      <div className="relative max-w-2xl mx-auto px-4 -mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
        <div className="min-w-0 space-y-4">
          {info.plans.length > 0 && (
            <section className="rounded-2xl bg-white shadow-sm ring-1 ring-gray-200/70 p-4">
              <h2 className="text-sm font-semibold text-gray-900 mb-3">{t('signupPlans')}</h2>
              <ul className="grid grid-cols-2 gap-3">
                {info.plans.map((p) => {
                  const picked = form.product_id === p.id
                  return (
                    <li key={p.id} className="min-w-0">
                      <button type="button" data-plan-card={p.id} aria-pressed={picked} onClick={() => pickPlan(p.id)}
                        className={`relative w-full h-full flex flex-col text-left rounded-xl overflow-hidden bg-white ring-1 transition ${
                          picked ? 'ring-2 ring-blue-600 shadow-md' : 'ring-gray-200 hover:ring-gray-300'}`}>
                        <div className="aspect-[4/3] w-full bg-gradient-to-br from-blue-50 to-cyan-50 flex items-center justify-center">
                          {p.image_url
                            ? <img src={p.image_url} alt="" loading="lazy" className="w-full h-full object-cover" />
                            : <Loka.MemberCard size={32} className="text-blue-300" accentOpacity={0} />}
                        </div>
                        {picked && (
                          <span className="absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-semibold">
                            <Loka.Check size={12} />{t('signupPicked')}
                          </span>
                        )}
                        <div className="flex-1 flex flex-col p-2.5">
                          <p className="text-sm font-semibold text-gray-900 leading-snug">{titleCase(p.name)}</p>
                          <p className="text-[11px] text-gray-500 mt-0.5">{planMeta(p)}</p>
                          {p.description && <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-3">{p.description}</p>}
                          <p className="mt-auto pt-2 text-sm font-bold text-blue-700 tabular-nums">{formatMoney(p.price)}</p>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
          {prices.map(([category, items]) => (
            <section key={category} className="rounded-2xl bg-white shadow-sm ring-1 ring-gray-200/70 p-4">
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
          {wa && (
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 text-xs text-green-700 font-semibold">
              <Loka.Whatsapp size={14} />{info.phone || `+${wa}`}
            </a>
          )}
        </div>

        <form ref={formRef} onSubmit={submit} className="scroll-mt-4 min-w-0 rounded-2xl bg-white shadow-sm ring-1 ring-gray-200/70 p-4 space-y-3">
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
          {info.plans.length > 0 && (
            <div className="space-y-1">
              <label htmlFor="su-plan" className={label}>{t('signupPlan')}</label>
              <select id="su-plan" value={form.product_id} onChange={(e) => set('product_id')(e.target.value)} className={input}>
                <option value="">{t('signupNoPlan')}</option>
                {info.plans.map((p) => (
                  <option key={p.id} value={p.id}>{`${titleCase(p.name)} — ${formatMoney(p.price)}`}</option>
                ))}
              </select>
            </div>
          )}
          <div className="space-y-1">
            <label htmlFor="su-notes" className={label}>{t('signupNotes')}</label>
            <textarea id="su-notes" value={form.notes} onChange={(e) => set('notes')(e.target.value)} maxLength={300}
              rows={2} className={input} />
          </div>
          {signup.isError && <p className="text-sm text-red-600">{publicErrorText(signup.error, 'signupFailed')}</p>}
          <button type="submit" disabled={!canSubmit}
            className="w-full py-3 rounded-xl bg-blue-600 text-white text-sm font-bold disabled:opacity-50">
            {signup.isPending ? t('signupSending') : t('signupSubmit')}
          </button>
        </form>
      </div>
      <PoweredByLoka />
    </div>
  )
}

/**
 * Tagihan QRIS paket: dipantau sampai lunas, atau ditandai sudah bayar.
 * Dengan WhatsApp admin: "sudah bayar" sekaligus membuka chat admin untuk
 * mengirim bukti, dan transfer bank ditawarkan lewat chat yang sama.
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
  const vars = wa && {
    business: wa.business, name: wa.name, phone: wa.phone,
    plan: titleCase(initial.plan_name), amount: formatMoney(initial.amount),
  }
  const paidWa = wa && vars ? waUrl(wa.number, t('signupWaPaidText', vars)) : null
  const transferWa = wa && vars ? waUrl(wa.number, t('signupWaTransferText', vars)) : null

  if (s === 'paid') return <p className="text-sm font-semibold text-green-700">{t('signupPaid')}</p>
  if (s === 'claimed') {
    return (
      <div className="space-y-3">
        <p className="text-sm text-gray-600">{t('signupClaimed')}</p>
        {paidWa && <WaButton primary href={paidWa} label={t('signupWaConfirm')} />}
      </div>
    )
  }
  return (
    <div className="space-y-3">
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
      {transferWa && <WaButton href={transferWa} label={t('signupTransferAsk')} />}
    </div>
  )
}
