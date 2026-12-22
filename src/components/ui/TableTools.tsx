import { Search, X } from '@/components/icons/loka'
import { t } from '@/lib/i18n'
import { PAGE_SIZES, type TableView } from '@/lib/tableView'
import Pagination from './Pagination'

export function TableSearchInput({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div className={className ?? 'relative min-w-[12rem] flex-1 sm:max-w-xs'}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={t('tableSearchPlaceholder')}
        aria-label={t('tableSearchPlaceholder')} data-table-search
        className="h-9 w-full rounded-xl border border-border bg-card pl-9 pr-8 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label={t('tableClearSearch')}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}

/** Pagination + pilihan baris per halaman; tidak tampil untuk tabel kecil. */
export function TablePagerBar<T extends object>({ view }: { view: TableView<T> }) {
  if (!view.enabled || view.size <= 0 || view.view.length <= PAGE_SIZES[0]) return null
  return (
    <div className="flex flex-col items-center justify-between gap-2 sm:flex-row" data-table-pager>
      {view.paged ? <div className="min-w-0 flex-1"><Pagination page={view.page} total={view.view.length} limit={view.size} onChange={view.setPage} /></div>
        : <p className="px-4 py-3 text-xs text-muted-foreground">{t('tableRowCount', { count: view.view.length })}</p>}
      <label className="flex shrink-0 items-center gap-2 px-4 pb-3 text-xs text-muted-foreground sm:pb-0">
        {t('tableRowsPerPage')}
        <select value={view.size} onChange={e => view.setSize(Number(e.target.value))} data-table-page-size
          className="h-8 rounded-lg border border-border bg-card px-2 text-xs text-foreground">
          {[...new Set([...PAGE_SIZES, view.pageSize])].filter(n => n > 0).sort((a, b) => a - b).map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
    </div>
  )
}

/** Baris "tidak ada yang cocok" untuk tabel yang digambar sendiri. */
export function TableNoMatchRow({ colSpan }: { colSpan: number }) {
  return <tr><td colSpan={colSpan}><div className="px-4 py-12 text-center text-sm text-muted-foreground">{t('tableNoMatch')}</div></td></tr>
}
