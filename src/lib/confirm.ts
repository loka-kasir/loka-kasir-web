import { create } from 'zustand'

interface ConfirmOptions {
  /** Tulisan tombol setuju: sebut tindakannya ("Hapus"), bukan "OK". */
  confirmLabel: string
  /** Bawaan "Batal". Untuk tindakan membatalkan, isi "Tidak jadi". */
  cancelLabel?: string
  /** Tindakan yang menghapus atau memutus sesuatu: tombolnya merah. */
  danger?: boolean
}

export interface ConfirmRequest extends ConfirmOptions {
  title: string
  body?: string
  /** Terisi: dialog meminta teks wajib, dan jawabannya teks itu. */
  input?: boolean
  returnFocus: HTMLElement | null
}

interface ConfirmState {
  open: boolean
  request: ConfirmRequest | null
  settle: (answer: string | null) => void
}

let resolvePending: ((answer: string | null) => void) | null = null

export const useConfirmStore = create<ConfirmState>((set) => ({
  open: false,
  request: null,
  // `request` dibiarkan supaya isinya tidak hilang selama animasi menutup.
  settle: (answer) => {
    const resolve = resolvePending
    resolvePending = null
    set({ open: false })
    resolve?.(answer)
  },
}))

/** Pertanyaannya menjadi judul, penjelasan sesudahnya menjadi isi. */
export function splitQuestion(message: string): { title: string; body?: string } {
  const at = message.indexOf('? ')
  return at < 0 ? { title: message } : { title: message.slice(0, at + 1), body: message.slice(at + 2).trim() }
}

function ask(message: string, options: ConfirmOptions, input: boolean): Promise<string | null> {
  useConfirmStore.getState().settle(null)
  const active = document.activeElement
  return new Promise((resolve) => {
    resolvePending = resolve
    useConfirmStore.setState({
      open: true,
      request: { ...splitQuestion(message), ...options, input, returnFocus: active instanceof HTMLElement ? active : null },
    })
  })
}

/** Pengganti `window.confirm`: dialog bergaya dasbor. Ditampilkan oleh ConfirmHost. */
export const confirmDialog = async (message: string, options: ConfirmOptions) => (await ask(message, options, false)) !== null

/** Pengganti `window.prompt`: jawaban yang sudah dirapikan, atau null bila dibatalkan. */
export const askText = (message: string, options: ConfirmOptions) => ask(message, options, true)
