import type React from 'react'

interface Props {
  children: React.ReactNode
  require?: 'pro'
  /** Nama fitur (dipertahankan untuk dokumentasi rute). */
  feature?: string
}

/**
 * Penanda rute berpaket Pro.
 *
 * Tidak ada lagi paket Gratis: setiap usaha memegang fitur Pro selama trial
 * atau langganan. Karena itu gerbang ini tidak menutup halaman; saat langganan
 * berakhir penulisan ditahan useCanWrite() dan penolakan 402 dari server, dan
 * begitu usahanya ditutup seluruh halaman diganti ClosedLayout.
 */
export default function PlanGate({ children }: Props) {
  return <>{children}</>
}
