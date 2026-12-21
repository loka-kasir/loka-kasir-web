import { useMemo, useState } from 'react'

/**
 * Cari, urut, dan potong-per-halaman di sisi klien — dipakai `DataTable` dan
 * tabel laporan yang barisnya digambar sendiri (`<table>` dengan baris khusus).
 * Satu sumber logika supaya kedua jenis tabel berperilaku sama.
 */

export type SortValue = string | number | boolean | null | undefined
export type SortState = { key: string; dir: 'asc' | 'desc' } | null

export const PAGE_SIZES = [10, 25, 50, 100]

export function primitive(v: unknown): v is string | number {
  return typeof v === 'string' || typeof v === 'number'
}

/** Semua nilai teks/angka pada baris (sampai satu tingkat objek di dalamnya). */
export function defaultSearchText(row: object): string {
  const parts: string[] = []
  for (const [key, v] of Object.entries(row)) {
    // ID/UUID tidak dibaca orang dan membuat "a1" cocok dengan baris acak.
    if (key === 'id' || key.endsWith('_id') || key === 'uuid') continue
    if (primitive(v)) parts.push(String(v))
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const inner of Object.values(v as Record<string, unknown>)) if (primitive(inner)) parts.push(String(inner))
    } else if (Array.isArray(v)) {
      for (const item of v) {
        if (primitive(item)) parts.push(String(item))
        else if (item && typeof item === 'object') for (const inner of Object.values(item as Record<string, unknown>)) if (primitive(inner)) parts.push(String(inner))
      }
    }
  }
  return parts.join(' ').toLowerCase()
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const isEmpty = (v: SortValue) => v === null || v === undefined || v === ''

export function compareValues(a: SortValue, b: SortValue): number {
  if (isEmpty(a) || isEmpty(b)) return isEmpty(a) === isEmpty(b) ? 0 : isEmpty(a) ? 1 : -1 // kosong selalu di bawah
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b)
  return collator.compare(String(a), String(b))
}

export interface TableViewOptions<T> {
  /** false = data apa adanya (mis. sudah dipotong server). */
  enabled?: boolean
  searchText?: (row: T) => string
  /** Nilai urut per kunci kolom. */
  getters?: Map<string, (row: T) => SortValue>
  /** Baris per halaman; 0 = tanpa pagination. */
  pageSize?: number
}

export function useTableView<T extends object>(data: T[], { enabled = true, searchText, getters, pageSize = 25 }: TableViewOptions<T> = {}) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortState>(null)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(pageSize)

  const view = useMemo(() => {
    if (!enabled) return data
    let rows = data
    const q = query.trim().toLowerCase()
    if (q) {
      const terms = q.split(/\s+/)
      rows = rows.filter(row => {
        const hay = searchText ? searchText(row).toLowerCase() : defaultSearchText(row)
        return terms.every(term => hay.includes(term))
      })
    }
    const getter = sort ? getters?.get(sort.key) : undefined
    if (sort && getter) {
      const dir = sort.dir === 'asc' ? 1 : -1
      rows = [...rows].sort((a, b) => {
        const va = getter(a)
        const vb = getter(b)
        const res = compareValues(va, vb)
        // Kosong tetap di bawah walau arah dibalik.
        return isEmpty(va) || isEmpty(vb) ? res : res * dir
      })
    }
    return rows
  }, [enabled, data, query, searchText, sort, getters])

  const paged = enabled && size > 0 && view.length > size
  const lastPage = paged ? Math.max(1, Math.ceil(view.length / size)) : 1
  const current = Math.min(page, lastPage)
  const visible = paged ? view.slice((current - 1) * size, current * size) : view

  return {
    query,
    /** Pencarian baru → kembali ke halaman pertama. */
    setQuery: (value: string) => { setQuery(value); setPage(1) },
    sort,
    toggleSort: (key: string) => {
      setPage(1)
      setSort(prev => !prev || prev.key !== key ? { key, dir: 'asc' } : prev.dir === 'asc' ? { key, dir: 'desc' } : null)
    },
    page: current,
    setPage,
    size,
    setSize: (value: number) => { setSize(value); setPage(1) },
    pageSize,
    /** Semua baris setelah dicari & diurutkan (untuk ekspor). */
    view,
    /** Baris halaman yang sedang tampil. */
    visible,
    paged,
    enabled,
    noMatch: enabled && query.trim() !== '' && data.length > 0 && view.length === 0,
  }
}

export type TableView<T extends object> = ReturnType<typeof useTableView<T>>

