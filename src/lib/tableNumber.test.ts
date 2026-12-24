import { describe, expect, it } from 'vitest'
import { tableNumber } from './tableNumber'

describe('tableNumber', () => {
  it('membuang awalan yang sudah ditulis di kalimatnya', () => {
    expect(tableNumber('Meja 4')).toBe('4')
    expect(tableNumber('table a2')).toBe('A2')
  })

  it('membiarkan nama lain apa adanya', () => {
    expect(tableNumber('a2')).toBe('A2')
    expect(tableNumber('Meja')).toBe('MEJA')
    expect(tableNumber('Mejalengka')).toBe('MEJALENGKA')
  })
})
