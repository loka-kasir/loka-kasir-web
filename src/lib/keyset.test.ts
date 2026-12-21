import { describe, expect, it } from 'vitest'
import { KeysetPager } from './keyset'

describe('KeysetPager', () => {
  it('halaman 1 dan halaman yang belum terjangkau tidak memakai cursor', () => {
    const p = new KeysetPager()
    expect(p.cursorFor(1)).toBeUndefined()
    expect(p.cursorFor(5)).toBeUndefined()
  })

  it('membalik berurutan memakai cursor halaman sebelumnya; total -1 memakai total terakhir', () => {
    const p = new KeysetPager()
    p.record(1, 'c2', 95)
    expect(p.cursorFor(2)).toBe('c2')
    p.record(2, 'c3', -1)
    expect(p.cursorFor(3)).toBe('c3')
    expect(p.total(-1)).toBe(95)
    expect(p.total(120)).toBe(120)
  })

  it('halaman terakhir (tanpa next_cursor) menghapus cursor lanjutan yang usang', () => {
    const p = new KeysetPager()
    p.record(1, 'c2', 20)
    p.record(1, undefined, 8)
    expect(p.cursorFor(2)).toBeUndefined()
  })
})
