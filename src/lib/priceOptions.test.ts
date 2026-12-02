import { describe, expect, it } from 'vitest'
import { optionRowsError, optionsToRows, rowsToOptions } from './priceOptions'

describe('baris harga lain di form produk', () => {
  it('barang biasa apa adanya, label dirapikan', () => {
    const rows = optionsToRows([{ label: 'Ecer', price: 3000 }])
    expect(rows).toEqual([{ label: 'Ecer', price: '3000' }])
    expect(rowsToOptions([{ label: '  Reseller ', price: '2500' }])).toEqual([{ label: 'Reseller', price: 2500 }])
  })

  it('kiloan dalam ons: tampil per ons, terkirim per kg', () => {
    const rows = optionsToRows([{ label: 'Ecer', price: 13000 }], 'ons')
    expect(rows).toEqual([{ label: 'Ecer', price: '1300' }])
    expect(rowsToOptions(rows, 'ons')).toEqual([{ label: 'Ecer', price: 13000 }])
  })

  it('baris kosong dilewati', () => {
    expect(rowsToOptions([{ label: '', price: '' }])).toEqual([])
    expect(optionRowsError([{ label: '', price: '' }])).toBeNull()
  })

  it('menolak isian yang ditolak server', () => {
    expect(optionRowsError([{ label: 'Ecer', price: '0' }])).toBe('priceOptionErrPrice')
    expect(optionRowsError([{ label: '', price: '1000' }])).toBe('priceOptionErrLabel')
    expect(optionRowsError([{ label: 'x'.repeat(21), price: '1000' }])).toBe('priceOptionErrLabel')
    expect(optionRowsError([{ label: 'Ecer', price: '1000' }, { label: ' ecer ', price: '900' }]))
      .toBe('priceOptionErrDuplicate')
    const six = Array.from({ length: 6 }, (_, i) => ({ label: `H${i}`, price: '1000' }))
    expect(optionRowsError(six)).toBe('priceOptionErrMax')
    expect(optionRowsError(six.slice(0, 5))).toBeNull()
  })
})
