import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { askText, confirmDialog, splitQuestion } from '@/lib/confirm'
import ConfirmHost from './ConfirmHost'

let host: HTMLDivElement
let root: Root
function Nav() {
  const navigate = useNavigate()
  return <button id="pindah" onClick={() => navigate('/lain')}>Pindah</button>
}

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root.render(<MemoryRouter><Nav /><ConfirmHost /></MemoryRouter>))
})
afterEach(() => { act(() => root.unmount()); host.remove() })

const dialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]')
const button = (label: string) => [...dialog()!.querySelectorAll('button')].find(b => b.textContent === label)!
// Janjinya dibungkus objek supaya pemanggil tidak ikut menunggu jawabannya.
const start = async <T,>(ask: () => Promise<T>) => {
  const box: { answer?: Promise<T> } = {}
  await act(async () => { box.answer = ask() })
  return box
}

it('memisahkan pertanyaan dari penjelasannya', () => {
  expect(splitQuestion('Hapus "A"?')).toEqual({ title: 'Hapus "A"?' })
  expect(splitQuestion('Matikan outlet ini? Kasir tidak bisa memilihnya.')).toEqual({ title: 'Matikan outlet ini?', body: 'Kasir tidak bisa memilihnya.' })
})

it('tindakan berbahaya mulai dari Batal, dan jawabannya mengikuti tombol', async () => {
  const no = await start(() => confirmDialog('Hapus "A"? Tidak bisa dibatalkan.', { confirmLabel: 'Hapus', danger: true }))
  expect(dialog()!.textContent).toContain('Tidak bisa dibatalkan.')
  expect(document.activeElement).toBe(button('Batal'))
  await act(async () => button('Batal').click())
  expect(await no.answer).toBe(false)

  const yes = await start(() => confirmDialog('Hapus "A"?', { confirmLabel: 'Hapus', danger: true }))
  await act(async () => button('Hapus').click())
  expect(await yes.answer).toBe(true)
})

it('Esc dan pindah halaman berarti batal', async () => {
  const esc = await start(() => confirmDialog('Hapus?', { confirmLabel: 'Hapus' }))
  await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  expect(await esc.answer).toBe(false)

  const nav = await start(() => confirmDialog('Hapus?', { confirmLabel: 'Hapus' }))
  await act(async () => document.querySelector<HTMLButtonElement>('#pindah')!.click())
  expect(await nav.answer).toBe(false)
})

it('alasan wajib diisi dan dirapikan', async () => {
  const ask = await start(() => askText('Alasan membatalkan sesi ini?', { confirmLabel: 'Batalkan', danger: true }))
  expect(button('Batalkan').disabled).toBe(true)
  const input = dialog()!.querySelector('input')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '  pelatih sakit ')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => button('Batalkan').click())
  expect(await ask.answer).toBe('pelatih sakit')
})
