import { cn } from '@/lib/utils'

interface StatCardProps {
  title: string
  value: string | number
  icon: React.ReactNode
  color?: 'blue' | 'green' | 'purple' | 'orange' | 'red'
  subtitle?: React.ReactNode
  loading?: boolean
  /** Kartu utama di barisnya: angkanya ikut berwarna. */
  emphasis?: boolean
}

// Kartu angka yang tenang: permukaan kartu + garis tipis, ikon abu-abu kecil
// di samping judul. Dulu tiap kartu punya latar pastel sendiri (hijau, jingga,
// biru, ungu) — empat warna yang tidak berarti apa-apa bersaing dengan
// angkanya. Warna kini hanya untuk angka di kartu `emphasis`, satu per baris.
const valueTone = {
  blue: 'text-primary',
  green: 'text-success',
  purple: 'text-primary',
  orange: 'text-warning',
  red: 'text-destructive',
}

export default function StatCard({ title, value, icon, color = 'blue', subtitle, loading, emphasis }: StatCardProps) {
  return (
    <div className="stat-card min-w-0 rounded-[14px] border border-border bg-card px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-xs font-medium leading-snug text-muted-foreground">{title}</p>
        <span aria-hidden="true" className="shrink-0 text-muted-foreground/80 [&>svg]:size-4">{icon}</span>
      </div>
      {loading ? <div className="mt-2 h-7 w-24 max-w-full animate-pulse rounded bg-foreground/8" />
        : <p className={cn('stat-value mt-1.5 font-semibold tracking-tight tabular-nums', emphasis ? valueTone[color] : 'text-foreground')} title={String(value)}>{value}</p>}
      {subtitle && <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">{subtitle}</p>}
    </div>
  )
}
