import { parseNumericInput } from '@/lib/materialUnits'

/** Harga satuan dari subtotal, 4 desimal (presisi kolom server). */
export function splitSubtotal(subtotal: string, quantity: string): string | null {
  const total = parseNumericInput(subtotal)
  const qty = parseNumericInput(quantity)
  if (!Number.isFinite(total) || !Number.isFinite(qty) || qty <= 0) return null
  return String(Math.round((total / qty) * 10000) / 10000)
}

export function rowSubtotal(row: { quantity_ordered: string; unit_cost: string; subtotal?: string }): number {
  if (row.subtotal !== undefined) return parseNumericInput(row.subtotal) || 0
  return Math.round((parseNumericInput(row.quantity_ordered) || 0) * (parseNumericInput(row.unit_cost) || 0) * 100) / 100
}

