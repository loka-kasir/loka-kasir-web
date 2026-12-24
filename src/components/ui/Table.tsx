import { useMemo, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, SwapV as ChevronsUpDown } from '@/components/icons/loka'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'
import type { CsvRow } from '@/lib/exportUtils'
import QueryErrorState from './QueryErrorState'
import { primitive, useTableView, type SortValue } from '@/lib/tableView'
import { TablePagerBar, TableSearchInput } from './TableTools'
import ExportMenu, { type ExportMenuProps } from './ExportMenu'

export interface Column<T> {
  key: string
  label: ReactNode
  render?: (row: T) => ReactNode
  className?: string
  /**
   * Nilai untuk mengurutkan kolom ini. Bawaannya `row[key]` bila nilainya teks
   * atau angka; kolom yang tidak punya keduanya tidak bisa diklik untuk urut.
   */
  sortValue?: (row: T) => SortValue
  /** Matikan urut untuk kolom ini walau nilainya bisa diurutkan. */
  sortable?: boolean
}

export interface TableExportOptions<T> extends Omit<ExportMenuProps, 'rows'> {
  /** Baris ekspor dari baris yang SEDANG tampil (sudah dicari & diurutkan, semua halaman). */
  rows: (rows: T[]) => CsvRow[]
}

interface TableProps<T> {
  columns: Column<T>[]
  data: T[]
  loading?: boolean
  emptyMessage?: string
  emptySlot?: ReactNode
  onRowClick?: (row: T) => void
  error?: unknown
  onRetry?: () => unknown
  /** Dense comparison reports can retain their horizontal table on small screens. */
  mobileLayout?: 'cards' | 'scroll'
  /**
   * Data sudah dipotong per halaman oleh server (halaman memasang `<Pagination>`
   * dan kolom cari sendiri). Pencarian, urut, dan pagination sisi klien
   * dimatikan supaya tidak hanya bekerja di satu halaman data.
   */
  serverPaginated?: boolean
  /** Kolom cari di atas tabel. Bawaan: tampil bila data lebih dari 5 baris. */
  searchable?: boolean
  /** Teks yang dicari per baris; bawaannya semua nilai teks/angka pada baris. */
  searchText?: (row: T) => string
  /** Baris per halaman untuk pagination sisi klien. Bawaan 25; 0 = tanpa pagination. */
  pageSize?: number
  /** Saringan milik halaman (pilihan status, tanggal, dsb.) — tampil di kiri kolom cari. */
  toolbar?: ReactNode
  /** Bungkus dengan kartu — untuk tabel yang berdiri sendiri, tidak di dalam kartu halaman. */
  framed?: boolean
  /** Tombol ekspor Excel/PDF/CSV atas baris yang tampil. */
  exportOptions?: TableExportOptions<T>
}

function sortGetter<T>(col: Column<T>, sample: T[]): ((row: T) => SortValue) | null {
  if (col.sortable === false || col.key === 'select' || col.key === 'actions') return null
  if (col.sortValue) return col.sortValue
  const key = col.key as keyof T
  const hasValue = sample.some(r => primitive((r as Record<string, unknown>)[col.key]))
  return hasValue ? (row: T) => row[key] as SortValue : null
}

export function DataTable<T extends object>({
  columns, data, loading, emptyMessage = t('emptyNoData'), emptySlot, onRowClick, mobileLayout = 'cards', error, onRetry,
  serverPaginated = false, searchable, searchText, pageSize = 25, toolbar, exportOptions, framed = false,
}: TableProps<T>) {
  const cards = mobileLayout === 'cards'
  const clientTools = !serverPaginated
  const showSearch = clientTools && (searchable ?? data.length > 5)

  const getters = useMemo(() => {
    const map = new Map<string, (row: T) => SortValue>()
    if (!clientTools) return map
    const sample = data.slice(0, 50)
    for (const col of columns) {
      const g = sortGetter(col, sample)
      if (g) map.set(col.key, g)
    }
    return map
  }, [columns, data, clientTools])
  const tv = useTableView(data, { enabled: clientTools, searchText, getters, pageSize })
  const { query, sort, toggleSort, view, visible, noMatch } = tv

  const primaryKey = columns.find(column => column.key !== 'select' && column.key !== 'actions')?.key
  const openRow = (event: React.MouseEvent, row: T) => {
    if ((event.target as Element).closest('button, a, input, select, textarea, [role="button"]')) return
    onRowClick?.(row)
  }

  const showToolbar = showSearch || toolbar || exportOptions

  return (
    <div className={cn('min-w-0 max-w-full', framed && 'rounded-2xl border border-border bg-card')} aria-busy={loading}>
      {showToolbar && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-3" data-table-toolbar>
          {toolbar}
          {showSearch && <TableSearchInput value={query} onChange={tv.setQuery} />}
          {exportOptions && (
            <ExportMenu {...exportOptions} className={cn('ml-auto', exportOptions.className)}
              disabled={exportOptions.disabled || loading || view.length === 0}
              rows={() => exportOptions.rows(view)} />
          )}
        </div>
      )}
      <div className={cn('min-w-0 max-w-full overflow-x-auto', framed && !showToolbar && 'rounded-2xl')}>
        <QueryErrorState error={error} onRetry={onRetry} />
        <table className={cn('w-full text-sm', cards && 'data-table-cards')}>
          <thead>
            <tr className="border-b border-border bg-muted/30">
              {columns.map(col => {
                const sortable = getters.has(col.key)
                const active = sort?.key === col.key ? sort.dir : null
                return (
                  <th key={col.key} scope="col" data-selection={col.key === 'select' ? 'true' : undefined} data-actions={col.key === 'actions' ? 'true' : undefined}
                    aria-sort={active === 'asc' ? 'ascending' : active === 'desc' ? 'descending' : undefined}
                    className={cn('px-4 py-3 text-left text-xs font-semibold text-muted-foreground', col.className)}>
                    {sortable ? (
                      <button type="button" onClick={() => toggleSort(col.key)} data-sort-key={col.key}
                        aria-label={typeof col.label === 'string' ? t('tableSortBy', { column: col.label }) : undefined}
                        className={cn('inline-flex items-center gap-1 rounded hover:text-foreground', active && 'text-foreground')}>
                        {col.label}
                        {active === 'asc' ? <ArrowUp className="size-3" /> : active === 'desc' ? <ArrowDown className="size-3" /> : <ChevronsUpDown className="size-3 opacity-40" />}
                      </button>
                    ) : col.label || (col.label === '' && <span className="sr-only">{t('labelActions')}</span>)}
                    {cards && col.key === 'select' && <span className="ml-2 whitespace-nowrap md:hidden">{t('tableSelectAll')}</span>}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {loading ? Array.from({ length: 5 }, (_, index) => <tr key={index} className="border-b border-border">
              {columns.map(col => <td key={col.key} className="px-4 py-3"><div className="h-4 animate-pulse rounded bg-muted" /></td>)}
            </tr>) : error && data.length === 0 ? null : noMatch ? <tr><td colSpan={columns.length}><div className="px-4 py-12 text-center text-muted-foreground">{t('tableNoMatch')}</div></td></tr>
              : visible.length === 0 ? <tr><td colSpan={columns.length}>{emptySlot ?? <div className="px-4 py-12 text-center text-muted-foreground">{emptyMessage}</div>}</td></tr>
              : visible.map((row, index) => <tr key={String((row as Record<string, unknown>).id ?? (row as Record<string, unknown>).transaction_id ?? index)}
                tabIndex={onRowClick ? 0 : undefined} onClick={event => openRow(event, row)}
                onKeyDown={onRowClick ? event => { if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); onRowClick(row) } } : undefined}
                className={cn('border-b border-border transition-colors hover:bg-muted/40', onRowClick && 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary')}>
                {columns.map(col => <td key={col.key} className={cn('px-4 py-3 text-foreground', col.className)} data-primary={col.key === primaryKey ? 'true' : undefined} data-actions={col.key === 'actions' || col.label === '' ? 'true' : undefined} data-selection={col.key === 'select' ? 'true' : undefined}>
                  {cards && <span className="table-cell-label" aria-hidden="true">{typeof col.label === 'string' ? col.label : t('tableSelectRow')}</span>}
                  <div className="table-cell-value">{col.render ? col.render(row) : String((row as Record<string, unknown>)[col.key] ?? '—')}</div>
                </td>)}
              </tr>)}
          </tbody>
        </table>
      </div>
      {!loading && <TablePagerBar view={tv} />}
    </div>
  )
}
