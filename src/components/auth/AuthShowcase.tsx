import type { CSSProperties } from 'react'
import { activeLocale, t } from '@/lib/i18n'
import { formatCurrency } from '@/lib/utils'

interface AuthShowcaseProps {
  title: string
  body: string
  /** Baris kecil di bawah teks, mis. masa gratis. */
  note?: string
  footer: string
}

// Contoh isi struk. Ini pratinjau produk, bukan data siapa pun: nama dan harga
// dibuat masuk akal untuk warung kopi supaya struknya terbaca sebagai struk.
const SAMPLE_ITEMS = [
  { name: 'Kopi susu gula aren', qty: 2, price: 18000 },
  { name: 'Roti bakar cokelat', qty: 1, price: 18000 },
  { name: 'Es teh manis', qty: 1, price: 6000 },
] as const

const PAPER = '#FDFCF9'

/** Tepi atas struk yang disobek dari gulungan printer thermal. */
const tornEdge: CSSProperties = {
  height: 10,
  backgroundImage: `linear-gradient(-45deg, ${PAPER} 5px, transparent 0), linear-gradient(45deg, ${PAPER} 5px, transparent 0)`,
  backgroundSize: '10px 10px',
  backgroundPosition: 'left bottom',
  backgroundRepeat: 'repeat-x',
}

/**
 * Panel kiri layar Masuk & Daftar. Satu bidang biru brand yang tenang dan satu
 * benda dari dunia kasir — struk thermal yang keluar dari tepi bawah panel —
 * menggantikan gradien, lingkaran transparan, dan chip "Gratis/Multi/Real-time".
 */
export default function AuthShowcase({ title, body, note, footer }: AuthShowcaseProps) {
  const total = SAMPLE_ITEMS.reduce((sum, item) => sum + item.qty * item.price, 0)
  const number = new Intl.NumberFormat('id-ID')
  const printedAt = new Intl.DateTimeFormat(activeLocale(), {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date())

  return (
    <aside className="relative hidden h-full shrink-0 flex-col overflow-hidden bg-blue-600 p-12 lg:flex lg:w-1/2">
      <img src="/logo.svg" alt="Loka Kasir" className="h-9 w-auto self-start brightness-0 invert" />

      <div className="mt-[min(12vh,7rem)] max-w-md shrink-0">
        <p className="text-4xl font-semibold leading-[1.15] tracking-tight text-balance text-white xl:text-[2.75rem]">{title}</p>
        <p className="mt-4 text-base leading-relaxed text-pretty text-white/85">{body}</p>
        {note && <p className="mt-6 text-sm font-medium text-white">{note}</p>}
      </div>

      <p className="absolute bottom-12 left-12 max-w-[7.5rem] text-xs text-pretty text-white/85 xl:max-w-[15rem]">{footer}</p>

      {/* Struk: hanya hiasan, isinya contoh — disembunyikan dari pembaca layar.
          Menempati sisa tinggi di bawah teks: di layar pendek ia terpotong tepi
          bawah panel, tidak pernah naik menimpa kalimat di atasnya. */}
      <div aria-hidden="true" className="pointer-events-none -mb-12 mt-10 flex min-h-0 flex-1 flex-col items-end xl:-mr-2">
      <div className="-mb-10 mt-auto w-[284px] shrink-0 rotate-[-2deg] drop-shadow-[0_18px_28px_rgba(7,20,64,0.35)] xl:w-[300px]">
        <div style={tornEdge} />
        <div className="px-6 pb-16 pt-4 receipt-mono text-[13px] leading-5 text-[#1F2430]" style={{ background: PAPER }}>
          <p className="text-center text-sm font-semibold">Warung Kopi Senja</p>
          <p className="text-center text-[11px] text-[#1F2430]/70">{printedAt}</p>
          <div className="my-3 border-t border-dashed border-[#1F2430]/25" />
          <ul className="space-y-2">
            {SAMPLE_ITEMS.map((item) => (
              <li key={item.name}>
                <p className="truncate">{item.name}</p>
                <p className="flex justify-between text-[#1F2430]/70 tabular-nums">
                  <span>{item.qty} × {number.format(item.price)}</span>
                  <span className="text-[#1F2430]">{number.format(item.qty * item.price)}</span>
                </p>
              </li>
            ))}
          </ul>
          <div className="my-3 border-t border-dashed border-[#1F2430]/25" />
          <p className="flex justify-between tabular-nums"><span>{t('labelSubtotal')}</span><span>{number.format(total)}</span></p>
          <p className="mt-1 flex justify-between text-base font-semibold tabular-nums"><span>{t('labelTotal')}</span><span>{formatCurrency(total)}</span></p>
          <p className="mt-1 flex justify-between text-[#1F2430]/70"><span>QRIS</span><span>{t('authReceiptPaid')}</span></p>
          <div className="my-3 border-t border-dashed border-[#1F2430]/25" />
          <p className="text-center text-[11px] text-[#1F2430]/70">{t('authReceiptThanks')}</p>
        </div>
      </div>
      </div>
    </aside>
  )
}
