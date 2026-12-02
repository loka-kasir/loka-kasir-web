import { pricePerWeightUnit, weightUnitScale, type WeightUnit } from '@/lib/money'
import type { MessageKey } from '@/lib/messages'
import type { PriceOption } from '@/types'

/** Satu baris "harga lain" seperti diketik — harga dalam satuan jual yang tampil. */
export interface PriceOptionRow {
  label: string
  price: string
}

/** Sama dengan batas server. */
export const MAX_PRICE_OPTIONS = 5
export const MAX_PRICE_OPTION_LABEL = 20

const round = (v: number, digits: number) => String(Number(v.toFixed(digits)))

/** Harga lain dari server → baris form. Barang terukur: per kg → per satuan jual. */
export function optionsToRows(options: PriceOption[] | undefined, unit?: WeightUnit): PriceOptionRow[] {
  return (options ?? []).map((o) => ({
    label: o.label,
    price: unit ? round(pricePerWeightUnit(o.price, unit), 2) : String(o.price),
  }))
}

/** Baris form → `price_options` untuk server. Baris kosong sama sekali dilewati. */
export function rowsToOptions(rows: PriceOptionRow[], unit?: WeightUnit): PriceOption[] {
  const out: PriceOption[] = []
  for (const r of rows) {
    const label = r.label.trim()
    const price = Number(r.price)
    if (label === '' || r.price.trim() === '' || !Number.isFinite(price)) continue
    out.push({
      label,
      price: unit ? Number(round((price * 1000) / weightUnitScale(unit), 2)) : price,
    })
  }
  return out
}

/**
 * Kesalahan pertama pada baris harga lain, atau null. Mengikuti aturan server:
 * maks 5, label 1..20 karakter (setelah trim) dan unik tanpa beda besar-kecil
 * huruf, harga > 0.
 */
export function optionRowsError(rows: PriceOptionRow[]): MessageKey | null {
  const filled = rows.filter((r) => r.label.trim() !== '' || r.price.trim() !== '')
  if (filled.length > MAX_PRICE_OPTIONS) return 'priceOptionErrMax'
  const seen = new Set<string>()
  for (const r of filled) {
    const label = r.label.trim()
    if (label.length < 1 || label.length > MAX_PRICE_OPTION_LABEL) return 'priceOptionErrLabel'
    const price = Number(r.price)
    if (r.price.trim() === '' || !Number.isFinite(price) || price <= 0) return 'priceOptionErrPrice'
    const key = label.toLocaleLowerCase()
    if (seen.has(key)) return 'priceOptionErrDuplicate'
    seen.add(key)
  }
  return null
}
