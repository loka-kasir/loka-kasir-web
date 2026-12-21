import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DataTable } from './Table'

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })
const click = (element: Element) => act(() => element.dispatchEvent(new MouseEvent('click', { bubbles: true })))
function type(input: HTMLInputElement, value: string) {
  act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })) })
}

const rows = Array.from({ length: 30 }, (_, i) => ({ id: `id-${i}`, name: `Produk ${String(i + 1).padStart(2, '0')}`, qty: (i * 7) % 11 }))
const columns = [{ key: 'name', label: 'Nama' }, { key: 'qty', label: 'Qty' }]
const bodyNames = () => [...host.querySelectorAll('tbody tr td:first-child .table-cell-value')].map(el => el.textContent)

describe('DataTable — alat sisi klien', () => {
  it('memotong per 25 baris dan berpindah halaman', () => {
    act(() => root.render(<DataTable data={rows} columns={columns} />))
    expect(host.querySelectorAll('tbody tr')).toHaveLength(25)
    click(host.querySelector('[aria-label*="2"][aria-current], nav button[aria-label$=" 2"]') ?? [...host.querySelectorAll('nav button')].find(b => b.textContent === '2')!)
    expect(host.querySelectorAll('tbody tr')).toHaveLength(5)
    expect(bodyNames()[0]).toBe('Produk 26')
  })

  it('mencari di semua halaman, bukan hanya halaman yang tampil', () => {
    act(() => root.render(<DataTable data={rows} columns={columns} />))
    type(host.querySelector('[data-table-search]') as HTMLInputElement, 'produk 29')
    expect(bodyNames()).toEqual(['Produk 29'])
  })

  it('ID tidak ikut dicari', () => {
    act(() => root.render(<DataTable data={rows} columns={columns} />))
    type(host.querySelector('[data-table-search]') as HTMLInputElement, 'id-3')
    expect(host.textContent).toContain('Tidak ada data yang cocok')
  })

  it('klik judul kolom mengurutkan naik lalu turun', () => {
    act(() => root.render(<DataTable data={rows} columns={columns} pageSize={0} />))
    const sortQty = host.querySelector('[data-sort-key="qty"]')!
    click(sortQty)
    const qtyCells = () => [...host.querySelectorAll('tbody tr td:nth-child(2) .table-cell-value')].map(el => Number(el.textContent))
    const asc = qtyCells()
    expect(asc).toEqual([...asc].sort((a, b) => a - b))
    click(sortQty)
    const desc = qtyCells()
    expect(desc).toEqual([...desc].sort((a, b) => b - a))
  })

  it('serverPaginated mematikan cari dan pagination klien', () => {
    act(() => root.render(<DataTable serverPaginated data={rows} columns={columns} />))
    expect(host.querySelector('[data-table-search]')).toBeNull()
    expect(host.querySelector('[data-sort-key]')).toBeNull()
    expect(host.querySelectorAll('tbody tr')).toHaveLength(30)
  })

  it('tabel kecil tidak memunculkan kolom cari', () => {
    act(() => root.render(<DataTable data={rows.slice(0, 3)} columns={columns} />))
    expect(host.querySelector('[data-table-search]')).toBeNull()
  })
})
