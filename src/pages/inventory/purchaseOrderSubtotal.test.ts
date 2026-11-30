import { describe, expect, it, vi } from 'vitest'

vi.mock('@/api/inventory', () => ({}))

import { rowSubtotal, splitSubtotal } from './PurchaseOrdersPage'

describe('subtotal PO yang diketik langsung', () => {
  it('membagi subtotal jadi harga satuan 4 desimal tanpa selisih perak', () => {
    const cost = splitSubtotal('50000', '12')
    expect(cost).toBe('4166.6667')
    expect(Math.round(12 * Number(cost) * 100) / 100).toBe(50000)
  })

  it('jumlah kosong atau nol tidak membagi', () => {
    expect(splitSubtotal('50000', '0')).toBeNull()
    expect(splitSubtotal('50000', '')).toBeNull()
  })

  it('subtotal diketik dipakai apa adanya; kalau tidak, jumlah × harga', () => {
    expect(rowSubtotal({ quantity_ordered: '12', unit_cost: '4166.6667', subtotal: '50000' })).toBe(50000)
    expect(rowSubtotal({ quantity_ordered: '12', unit_cost: '6000' })).toBe(72000)
  })
})
