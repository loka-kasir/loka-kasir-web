import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface UIState {
  mobileSidebarOpen: boolean
  /** Laci menu keluar dari sisi tombol yang membukanya. */
  mobileSidebarSide: 'left' | 'right'
  openMobileSidebar: (side: 'left' | 'right') => void
  closeMobileSidebar: () => void

  /** Mode Sederhana: sembunyikan menu lanjutan dari Sidebar. */
  simpleMode: boolean
  setSimpleMode: (v: boolean) => void
  toggleSimpleMode: () => void

  /** Sidebar desktop menciut menjadi rail ikon, seperti di layar Kasir tablet. */
  sidebarCollapsed: boolean
  toggleSidebarCollapsed: () => void
}

/**
 * Default Mode Sederhana.
 *
 * Pengguna baru (browser bersih, belum pernah login) mulai dari mode sederhana
 * agar Sidebar tidak langsung padat. Pengguna lama — yang sudah punya token di
 * localStorage saat versi ini pertama dimuat — tetap melihat menu lengkap
 * supaya tidak kaget menunya "hilang".
 */
function defaultSimpleMode(): boolean {
  try {
    return !localStorage.getItem('token')
  } catch {
    return true
  }
}

export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      mobileSidebarOpen: false,
      mobileSidebarSide: 'left',
      openMobileSidebar: (side) => set({ mobileSidebarOpen: true, mobileSidebarSide: side }),
      closeMobileSidebar: () => set({ mobileSidebarOpen: false }),

      simpleMode: defaultSimpleMode(),
      setSimpleMode: (v) => set({ simpleMode: v }),
      toggleSimpleMode: () => set({ simpleMode: !get().simpleMode }),

      sidebarCollapsed: false,
      toggleSidebarCollapsed: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
    }),
    {
      name: 'loka-ui',
      // mobileSidebarOpen sengaja tidak dipersist — selalu tertutup saat load.
      partialize: (s) => ({ simpleMode: s.simpleMode, sidebarCollapsed: s.sidebarCollapsed }),
    }
  )
)
