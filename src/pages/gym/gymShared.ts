import { useAuthStore } from '@/store/authStore'
import { t } from '@/lib/i18n'

/** Kursus renang menyebut anggotanya "murid", gym "member" — sama dengan
 *  istilah aplikasi kasir. */
export function useIsSwim(): boolean {
  const code = useAuthStore(s => s.user?.business?.business_vertical?.code ?? '')
  return code.toUpperCase() === 'RENANG'
}

export function membersTitle(swim: boolean): string {
  return swim ? t('gmStudents') : t('gmMembers')
}

export const inputCls = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'
export const primaryBtn = 'inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50'
export const outlineBtn = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold hover:bg-muted disabled:opacity-50'

/** "2026-12-07" → tanggal lokal singkat. */
export function ymdLabel(ymd: string | null | undefined, locale: string): string {
  if (!ymd) return '–'
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(y, m - 1, d))
}

export function ymd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
