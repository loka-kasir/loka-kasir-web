import { useEffect, useRef, useState } from 'react'
import * as Loka from '@/components/icons/loka'
import { t } from '@/lib/i18n'

/**
 * Banner promo yang bergeser di atas daftar menu QR.
 *
 * Digeser dengan jari (scroll-snap) dan maju sendiri tiap beberapa detik;
 * berhenti maju selama pembeli menyentuhnya, supaya banner yang sedang
 * dibaca tidak ditarik pergi. Satu banner tampil diam tanpa titik.
 */
export function PromoBanners({ urls }: { urls: string[] }) {
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [held, setHeld] = useState(false)

  useEffect(() => {
    if (urls.length < 2 || held) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) return
    const id = window.setInterval(() => {
      const el = track.current
      if (!el) return
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % urls.length
      el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
    }, 4500)
    return () => window.clearInterval(id)
  }, [urls.length, held])

  if (urls.length === 0) return null
  return (
    <section aria-label={t('menuPromoLabel')} className="relative">
      <div
        ref={track}
        data-testid="promo-banners"
        onScroll={(e) => {
          const el = e.currentTarget
          if (el.clientWidth > 0) setIndex(Math.round(el.scrollLeft / el.clientWidth))
        }}
        onPointerDown={() => setHeld(true)}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        className="flex overflow-x-auto snap-x snap-mandatory rounded-2xl ring-1 ring-gray-200/70 bg-gray-100 [scrollbar-width:none]"
      >
        {urls.map((u, i) => (
          <img
            key={u}
            src={u}
            alt={t('menuPromoSlide', { n: i + 1, total: urls.length })}
            loading={i === 0 ? 'eager' : 'lazy'}
            className="w-full shrink-0 snap-center aspect-[12/5] object-cover"
          />
        ))}
      </div>
      {urls.length > 1 && (
        <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1.5 pointer-events-none">
          {urls.map((u, i) => (
            <span
              key={u}
              className={`h-1.5 rounded-full transition-[width,background-color] motion-reduce:transition-none ${i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`}
            />
          ))}
        </div>
      )}
    </section>
  )
}

const popupSeenKey = (scope: string, url: string) => `loka:menu-promo-popup:${scope}:${url}`

/** Popup yang sudah ditutup baru muncul lagi setelah selang ini. */
export const PROMO_POPUP_QUIET_MS = 12 * 60 * 60 * 1000

function popupSeenRecently(key: string): boolean {
  try {
    const at = Number(localStorage.getItem(key))
    return at > 0 && Date.now() - at < PROMO_POPUP_QUIET_MS
  } catch {
    return false
  }
}

/**
 * Gambar promo yang muncul sekali saat menu dibuka.
 *
 * Sekali per 12 jam per HP untuk gambar yang sama. Bukan per sesi tab:
 * memindai ulang QR meja membuka tab baru, dan pembeli yang sudah menutup
 * popup-nya tidak boleh disodori lagi di tengah makan. Gambar baru dari
 * pemilik muncul lagi karena kuncinya memuat alamat gambarnya.
 */
export function PromoPopup({ url, scope }: { url: string; scope: string }) {
  // Berkunci alamat gambar: gambar baru dari pemilik selagi menu terbuka
  // (menu dimuat ulang) memulai keadaannya sendiri, bukan mewarisi "sudah
  // ditutup" milik gambar lama.
  return <PopupFor key={`${scope}:${url}`} url={url} scope={scope} />
}

function PopupFor({ url, scope }: { url: string; scope: string }) {
  const [open, setOpen] = useState(() => !popupSeenRecently(popupSeenKey(scope, url)))
  const [loaded, setLoaded] = useState(false)

  const close = () => {
    setOpen(false)
    try {
      localStorage.setItem(popupSeenKey(scope, url), String(Date.now()))
    } catch {
      // Mode privat tanpa penyimpanan: popup cukup ditutup untuk kunjungan ini.
    }
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!open) return null
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('menuPromoLabel')}
      onClick={close}
      // Tersembunyi sampai gambarnya termuat: gambar yang gagal dimuat tidak
      // boleh meninggalkan layar gelap kosong yang menghalangi menu.
      className={`fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/60 transition-opacity ${loaded ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
    >
      <div className="relative max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
        <img
          src={url}
          alt={t('menuPromoLabel')}
          onLoad={() => setLoaded(true)}
          onError={close}
          className="w-full max-h-[75vh] object-contain rounded-2xl shadow-2xl bg-white"
        />
        <button
          onClick={close}
          aria-label={t('actionClose')}
          className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-white text-gray-700 shadow-lg flex items-center justify-center active:bg-gray-100"
        >
          <Loka.X size={18} />
        </button>
      </div>
    </div>
  )
}
