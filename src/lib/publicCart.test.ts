import { describe, expect, it } from 'vitest'
import { lineTotal, lineUnitPrice, lineUsesMemberPrice, orderItemsFromCart, qtyInCart, stockKey, stockLimits, tierUnitPrice } from './publicCart'

describe('orderItemsFromCart', () => {
  it('mengirim jumlah dari keranjang, bukan quantity awal payload', () => {
    const items = orderItemsFromCart([
      { qty: 3, payload: { item_type: 'PRODUCT', reference_id: 'teh', quantity: 1, attributes: [] } },
      {
        qty: 2,
        payload: {
          item_type: 'VARIANT',
          reference_id: 'kopi-besar',
          quantity: 1,
          attributes: [{ product_attribute_id: 'gula', additional_price: 0 }],
        },
      },
    ])
    expect(items).toEqual([
      { item_type: 'PRODUCT', reference_id: 'teh', quantity: 3, attributes: [] },
      {
        item_type: 'VARIANT',
        reference_id: 'kopi-besar',
        quantity: 2,
        attributes: [{ product_attribute_id: 'gula', additional_price: 0 }],
      },
    ])
  })

  it('tidak mengubah payload yang tersimpan di keranjang', () => {
    const payload = { item_type: 'PRODUCT' as const, reference_id: 'teh', quantity: 1, attributes: [] }
    orderItemsFromCart([{ qty: 4, payload }])
    expect(payload.quantity).toBe(1)
  })

  it('baris tanpa jumlah tidak ikut dipesan', () => {
    expect(
      orderItemsFromCart([{ qty: 0, payload: { item_type: 'PRODUCT', reference_id: 'x', quantity: 1 } }]),
    ).toEqual([])
  })
})

describe('harga grosir di keranjang menu publik', () => {
  const tiers = [{ min_qty: 12, price: 8000 }, { min_qty: 3, price: 9000 }]
  const line = (qty: number, addon = 0) => ({ qty, unitPrice: 10000 + addon, basePrice: 10000, tiers })

  it('tingkat tertinggi yang tercapai, sama dengan server', () => {
    expect(lineTotal(line(2))).toBe(20000)
    expect(lineTotal(line(3))).toBe(27000)
    expect(lineTotal(line(12))).toBe(96000)
  })

  it('add-on tetap ditambahkan di atas harga grosir', () => {
    expect(lineUnitPrice(line(3, 2000))).toBe(11000)
  })

  it('tingkat yang tidak lebih murah diabaikan', () => {
    expect(tierUnitPrice([{ min_qty: 3, price: 12000 }], 5, 10000)).toBe(10000)
    expect(tierUnitPrice(undefined, 5, 10000)).toBe(10000)
  })
})

describe('harga member di keranjang menu publik', () => {
  const esJeruk = { qty: 2, unitPrice: 8000, basePrice: 8000, memberPrice: 6500 }

  it('member membayar harga member, bukan member membayar harga biasa', () => {
    expect(lineTotal(esJeruk)).toBe(16000)
    expect(lineTotal(esJeruk, true)).toBe(13000)
    expect(lineUsesMemberPrice(esJeruk, true)).toBe(true)
    expect(lineUsesMemberPrice(esJeruk, false)).toBe(false)
  })

  it('add-on tetap ditambahkan di atas harga member', () => {
    expect(lineUnitPrice({ ...esJeruk, unitPrice: 10000 }, true)).toBe(8500)
  })

  it('grosir yang lebih murah mengalahkan harga member, sama dengan server', () => {
    const line = { qty: 10, unitPrice: 25000, basePrice: 25000, memberPrice: 22000, tiers: [{ min_qty: 10, price: 20000 }] }
    expect(lineUnitPrice(line, true)).toBe(20000)
    expect(lineUsesMemberPrice(line, true)).toBe(false)
  })
})

describe('stockLimits', () => {
  const product = (over: Record<string, unknown>) =>
    ({ id: 'p', has_variant: false, track_stock: true, ignore_stock_check: null, stock: 1, is_weight_based: false, variants: null, ...over }) as never

  it('membatasi barang yang dilacak sebanyak stok outlet', () => {
    const limits = stockLimits([product({ id: 'kecap', stock: 1 }), product({ id: 'habis', stock: -2 })])
    expect(limits.get('PRODUCT:kecap')).toBe(1)
    expect(limits.get('PRODUCT:habis')).toBe(0)
  })

  it('tidak membatasi barang tanpa lacak stok, abaikan cek stok, atau timbang', () => {
    const limits = stockLimits([
      product({ id: 'a', track_stock: false }),
      product({ id: 'b', ignore_stock_check: true }),
      product({ id: 'c', is_weight_based: true, stock: 1200 }),
    ])
    expect(limits.size).toBe(0)
  })

  it('varian mengikuti setelannya sendiri, selain itu produknya', () => {
    const limits = stockLimits([product({
      id: 'air', has_variant: true, track_stock: true,
      variants: [
        { id: 'botol', stock: 3, track_stock: null, ignore_stock_check: null },
        { id: 'sachet', stock: 0, track_stock: false, ignore_stock_check: null },
      ],
    })])
    expect(limits.get('VARIANT:botol')).toBe(3)
    expect(limits.has('VARIANT:sachet')).toBe(false)
    expect(limits.has('PRODUCT:air')).toBe(false)
  })

  it('menjumlah semua baris keranjang barang yang sama', () => {
    const line = (qty: number, id: string) => ({ qty, payload: { item_type: 'PRODUCT' as const, reference_id: id, quantity: 1, attributes: [] } })
    expect(qtyInCart([line(2, 'kecap'), line(1, 'kecap'), line(5, 'lain')], stockKey({ item_type: 'PRODUCT', reference_id: 'kecap' }))).toBe(3)
  })
})
