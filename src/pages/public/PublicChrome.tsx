import { cn } from '@/lib/utils'
import { useState, type ComponentType, type ReactNode, useLayoutEffect } from 'react'
import * as Loka from '@/components/icons/loka'
import type { LokaIconProps } from '@/components/icons/loka'
import { t } from '@/lib/i18n'
import { useLocaleStore } from '@/store/localeStore'

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('')

/**
 * Kepala halaman pembeli (menu QR, cek pesanan, booking, saldo): biru brand,
 * logo toko di tile putih, dan motif ikon Loka samar di pojok — satu bentuk
 * untuk semua halaman publik.
 */
export function PublicHeader({ logo, name, subtitle, motif: Motif = Loka.Store, actions, children }: {
  logo?: string | null
  name: string
  subtitle?: string | null
  /** Ikon Loka besar yang samar di pojok kanan — sesuai halamannya. */
  motif?: ComponentType<LokaIconProps>
  /** Chip di kanan judul (meja, pesanan saya, judul halaman). */
  actions?: ReactNode
  /** Isi tambahan di bawah judul, masih di atas latar biru. */
  children?: ReactNode
}) {
  // Halaman pelanggan selalu terang. Bila browser ini pernah dipakai pemilik
  // dengan tema gelap, isian dan tanggal jadi putih di atas putih.
  useLayoutEffect(() => {
    const root = document.documentElement
    if (!root.classList.contains('dark')) return
    root.classList.remove('dark')
    return () => root.classList.add('dark')
  }, [])
  const [brokenLogo, setBrokenLogo] = useState<string | null>(null)
  const showLogo = !!logo && brokenLogo !== logo
  return (
    <header className="relative overflow-hidden bg-blue-600 text-white">
      <Motif size={168} strokeWidth={1.5} accent="#fff" accentOpacity={0.08}
        className="pointer-events-none absolute -right-8 -top-6 text-white/10 rotate-[-12deg]" />
      <div className="relative max-w-2xl mx-auto px-4 pt-4 pb-8">
        <div className="flex items-center gap-3">
          {showLogo ? (
            <img
              src={logo}
              alt={name}
              onError={() => setBrokenLogo(logo)}
              className="w-11 h-11 rounded-2xl object-contain p-0.5 bg-white shadow-sm ring-2 ring-white/40 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-2xl bg-white text-blue-700 shadow-sm ring-2 ring-white/40 flex items-center justify-center text-sm font-semibold tracking-tight shrink-0">
              {initials(name)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-base sm:text-lg font-semibold leading-tight text-balance line-clamp-2">{name}</h1>
            {subtitle && (
              <p className="mt-0.5 text-xs leading-snug text-white/90 line-clamp-2">{subtitle}</p>
            )}
          </div>
          {actions}
          <LanguageToggle />
        </div>
        {children}
      </div>
    </header>
  )
}

/**
 * Tombol ID/EN di kepala halaman publik. Bawaannya Bahasa Indonesia; pilihan
 * diingat di peramban ini (sama dengan dasbor). Sengaja tidak mengubah bahasa
 * bisnis seperti menu bahasa dasbor — ini peramban pembeli, bukan pemilik.
 */
function LanguageToggle() {
  const locale = useLocaleStore((s) => s.locale)
  const setLocale = useLocaleStore((s) => s.setLocale)
  return (
    <HeaderChip label={t('language')} className="min-w-8 min-h-8 justify-center" onClick={() => setLocale(locale === 'id' ? 'en' : 'id')}>
      <span data-public-locale={locale}>{locale.toUpperCase()}</span>
    </HeaderChip>
  )
}

/** Chip kaca di kepala halaman — tombol bila [onClick] ada. */
export function HeaderChip({ icon: Icon, children, onClick, label, className = '' }: {
  icon?: ComponentType<LokaIconProps>
  children: ReactNode
  onClick?: () => void
  label?: string
  className?: string
}) {
  const cls = `shrink-0 flex items-center gap-1.5 text-xs font-semibold bg-white/10 ring-1 ring-white/25 rounded-full px-3 py-1.5 ${className}`
  const body = <>{Icon && <Icon size={14} accent="#fff" accentOpacity={0.25} />}<span className={cn('truncate', Icon && 'max-[359px]:sr-only')}>{children}</span></>
  return onClick
    ? <button type="button" onClick={onClick} aria-label={label} className={`${cls} active:bg-white/25`}>{body}</button>
    : <span className={cls}>{body}</span>
}

/** Tile ikon beraksen untuk layar status & kartu info. */
export function IconTile({ icon: Icon, tone = 'blue', size = 'md' }: {
  icon: ComponentType<LokaIconProps>
  tone?: 'blue' | 'emerald' | 'amber' | 'red' | 'gray'
  size?: 'sm' | 'md' | 'lg'
}) {
  const tones = {
    blue: 'bg-blue-50 text-blue-600 ring-blue-100',
    emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    amber: 'bg-amber-50 text-amber-600 ring-amber-100',
    red: 'bg-red-50 text-red-600 ring-red-100',
    gray: 'bg-gray-100 text-gray-500 ring-gray-200',
  }
  const dims = { sm: ['w-9 h-9 rounded-xl', 18], md: ['w-12 h-12 rounded-2xl', 24], lg: ['w-16 h-16 rounded-3xl', 32] } as const
  const [box, px] = dims[size]
  return (
    <div className={`${box} ${tones[tone]} ring-1 flex items-center justify-center shrink-0`}>
      <Icon size={px} />
    </div>
  )
}

/** Putaran tunggu halaman publik; `amber` untuk menunggu kasir. */
export function Spinner({ size = 'md', tone = 'blue' }: { size?: 'sm' | 'md'; tone?: 'blue' | 'amber' }) {
  return (
    <span role="status" aria-label={t('loading')}
      className={cn('block shrink-0 rounded-full border-2 animate-spin', size === 'sm' ? 'w-6 h-6' : 'w-8 h-8',
        tone === 'amber' ? 'border-amber-200 border-t-amber-600' : 'border-blue-200 border-t-blue-600')} />
  )
}

/** Layar penuh selagi data pertama dimuat. */
export function PublicLoading() {
  return <div className="min-h-screen bg-gray-50 flex items-center justify-center"><Spinner /></div>
}

/**
 * Layar penuh saat tautan atau QR tidak bisa dibuka — satu bentuk untuk semua
 * halaman publik. `children` untuk jalan keluarnya, bila ada.
 */
export function PublicNotice({ icon, title, body, children, role }: {
  icon: ComponentType<LokaIconProps>
  title: ReactNode
  body?: ReactNode
  children?: ReactNode
  role?: 'alert'
}) {
  return (
    <div role={role} className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6 py-10 text-center">
      <IconTile icon={icon} size="lg" />
      <h1 className="mt-4 max-w-xs text-lg font-semibold leading-snug text-balance text-gray-900">{title}</h1>
      {body && <p className="mt-2 max-w-sm text-sm text-gray-600">{body}</p>}
      {children && <div className="mt-5">{children}</div>}
      <PoweredByLoka />
    </div>
  )
}

/** Jejak brand di kaki halaman pembeli. */
export function PoweredByLoka() {
  return (
    <a href="https://www.lokakasir.id" target="_blank" rel="noreferrer"
      className="mx-auto mt-8 flex w-fit items-center gap-1.5 rounded-full px-3 py-2 text-xs text-gray-500 active:bg-gray-100">
      {t('publicPoweredBy')}
      <img src="/icon-current.svg" alt="" className="w-4 h-4 rounded" />
      <span className="font-semibold text-gray-600">Loka Kasir</span>
    </a>
  )
}
