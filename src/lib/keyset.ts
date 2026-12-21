import { useMemo } from 'react'

/**
 * Pagination hibrida: nomor halaman tetap ada, tetapi membalik halaman
 * berurutan (Berikutnya/Sebelumnya — yang paling sering dilakukan) memakai
 * cursor keyset dari server, bukan OFFSET.
 *
 * OFFSET membuat server membaca lalu membuang semua baris sebelum halaman
 * yang diminta — halaman ke-300 riwayat transaksi membaca 3.000 nota dulu.
 * Dengan cursor, server langsung melompat lewat index ke baris setelah nota
 * terakhir halaman sebelumnya, dan COUNT(*) tidak dihitung ulang (server
 * mengembalikan total -1; total dari halaman pertama yang dipakai).
 *
 * Lompat ke nomor yang belum pernah dibuka (mis. 1 → 37) tetap memakai OFFSET
 * — satu-satunya cara tanpa cursor — lalu halaman sesudahnya kembali keyset.
 */
export class KeysetPager {
  private cursors = new Map<number, string>()
  private knownTotal = 0

  /** Cursor yang MEMULAI halaman `page`, bila halaman sebelumnya sudah dimuat. */
  cursorFor(page: number): string | undefined {
    return page > 1 ? this.cursors.get(page) : undefined
  }

  /** Catat hasil satu halaman: cursor halaman berikutnya + total (bila dihitung). */
  record(page: number, nextCursor: string | undefined | null, total: number | undefined | null) {
    if (nextCursor) this.cursors.set(page + 1, nextCursor)
    else this.cursors.delete(page + 1)
    if (typeof total === 'number' && total >= 0) this.knownTotal = total
  }

  /** Total untuk pagination: dari server bila dihitung, selain itu total terakhir yang diketahui. */
  total(serverTotal: number | undefined | null): number {
    return typeof serverTotal === 'number' && serverTotal >= 0 ? serverTotal : this.knownTotal
  }
}

/**
 * Satu `KeysetPager` per kombinasi saringan. Saringan berubah → pager baru,
 * karena cursor dari saringan lama menunjuk ke daftar yang lain.
 */
export function useKeysetPager(filterKey: string): KeysetPager {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja: pager baru setiap saringan berubah
  return useMemo(() => new KeysetPager(), [filterKey])
}
