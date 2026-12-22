import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Download, TableChart as FileSpreadsheet, Document as FileText, Loader as Loader2, TableChart as Sheet } from '@/components/icons/loka'
import toast from 'react-hot-toast'
import { exportData, type CsvRow, type ExportFormat } from '@/lib/exportUtils'
import { useAuthStore } from '@/store/authStore'
import { useOutletStore } from '@/store/outletStore'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

/** `undefined` = tidak ada yang diekspor (mis. data belum siap). */
type ExportRowsResult = CsvRow[] | undefined | void

export interface ExportMenuProps {
  /**
   * Baris yang diekspor — dipanggil saat format dipilih, bukan setiap render.
   * Boleh async (mis. mengambil semua halaman dari server lebih dulu).
   */
  rows: () => ExportRowsResult | Promise<ExportRowsResult>
  /** Nama berkas tanpa tanggal & ekstensi, mis. 'barang-tidak-laku'. */
  filename: string
  /** Judul di kop PDF dan nama sheet Excel. */
  title?: string
  /** Baris kedua kop PDF (periode/saringan). Nama outlet aktif ditambahkan otomatis. */
  subtitle?: string
  withTotal?: boolean
  disabled?: boolean
  className?: string
  /** Label tombol; bawaan "Ekspor". */
  label?: string
}

const FORMATS: { format: ExportFormat; label: () => string; icon: typeof FileText }[] = [
  { format: 'xlsx', label: () => t('exportExcel'), icon: FileSpreadsheet },
  { format: 'pdf', label: () => t('exportPdf'), icon: FileText },
  { format: 'csv', label: () => t('exportCsvFormat'), icon: Sheet },
]

/**
 * Tombol ekspor tiga format (Excel, PDF, CSV) dari satu sumber baris.
 *
 * Setiap laporan cukup menyiapkan `rows()` — baris datar berkunci judul kolom —
 * dan ketiga format ikut: baris TOTAL, kop PDF berisi nama usaha + outlet +
 * periode, dan nama berkas bertanggal semuanya diurus `exportData`.
 */
export default function ExportMenu({ rows, filename, title, subtitle, withTotal, disabled, className, label }: ExportMenuProps) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<ExportFormat | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  // Tombol di sisi kiri layar ponsel: buka ke kanan supaya menu tidak terpotong.
  const [alignLeft, setAlignLeft] = useState(false)
  const businessName = useAuthStore(s => s.user?.business?.business_name)
  const outletName = useOutletStore(s => s.selected?.name)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const run = async (format: ExportFormat) => {
    setOpen(false)
    setBusy(format)
    try {
      const data = await rows()
      if (!data || !data.length) return
      const sub = [outletName, subtitle].filter(Boolean).join(' · ')
      await exportData(format, data, filename, { title, subtitle: sub || undefined, businessName, withTotal })
    } catch {
      toast.error(t('exportFailed'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div ref={ref} className={cn('relative inline-flex', className)}>
      <button type="button" disabled={disabled || busy !== null} aria-haspopup="menu" aria-expanded={open}
        aria-label={t('exportChooseFormat')} data-export-menu
        onClick={e => { setAlignLeft(e.currentTarget.getBoundingClientRect().right < 184); setOpen(o => !o) }}
        className="flex h-9 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium text-muted-foreground transition hover:bg-muted disabled:opacity-40">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
        <span>{label ?? t('actionExport')}</span>
        <ChevronDown className="size-3.5" />
      </button>
      {open && (
        <div role="menu" className={cn('absolute top-full z-30 mt-1 w-44 overflow-hidden rounded-xl border border-border bg-card py-1 shadow-lg', alignLeft ? 'left-0' : 'right-0')}>
          {FORMATS.map(({ format, label: l, icon: Icon }) => (
            <button key={format} type="button" role="menuitem" data-export-format={format} onClick={() => void run(format)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-foreground hover:bg-muted">
              <Icon className="size-4 text-muted-foreground" />{l()}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
