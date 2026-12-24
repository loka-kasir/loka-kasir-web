import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isLocaleLoaded, loadLocale, matchLocale, setActiveLocale, type Locale } from '@/lib/i18n'

interface LocaleState {
  locale: Locale
  setLocale: (locale: Locale) => void
}

/**
 * Bahasa dasbor.
 *
 * Disimpan terpisah dari `authStore` dan sengaja TIDAK dibersihkan saat logout:
 * layar login juga perlu bahasa yang benar, dan itulah layar tempat pengguna
 * paling butuh membaca instruksinya. Pola persist-nya sama seperti `themeStore`.
 *
 * Bawaannya Bahasa Indonesia; bahasa Inggris dipilih lewat menu bahasa dan
 * diingat di peramban ini.
 */
let requested: Locale | null = null

export const useLocaleStore = create<LocaleState>()(
  persist(
    (set) => ({
      locale: initialLocale(),
      setLocale: (locale) => {
        requested = locale
        const apply = () => {
          // Pilihan terakhir yang menang bila tombolnya ditekan berkali-kali
          // selagi katalognya masih diunduh.
          if (requested !== locale) return
          setActiveLocale(locale)
          set({ locale })
        }
        if (isLocaleLoaded(locale)) apply()
        // Katalog gagal diunduh (jaringan putus): bahasanya tidak jadi berganti.
        else loadLocale(locale).then(apply, () => { requested = null })
      },
    }),
    {
      name: 'loka-locale',
      // Bahasa Melayu dan Jepang pernah tersedia. Pilihan tersimpan yang kini
      // tidak punya katalog ditebak ulang, bukan dibiarkan jatuh ke `[kunci]`.
      merge: (persisted, current) => {
        const saved = (persisted as Partial<LocaleState> | undefined)?.locale
        return { ...current, locale: matchLocale(saved) ?? initialLocale() }
      },
      onRehydrateStorage: () => (state) => {
        // Nilai tersimpan diterapkan ke lapisan i18n saat rehidrasi. Tanpa ini,
        // store-nya ingat pilihan pengguna tetapi `t()` tetap memakai bawaan —
        // teks dan angka jadi berbeda bahasa sampai pengguna menggantinya lagi.
        setActiveLocale(state?.locale ?? initialLocale())
      },
    },
  ),
)

/**
 * Bahasa untuk pengunjung yang belum pernah memilih apa pun: Bahasa
 * Indonesia, apa pun bahasa peramban atau zona waktunya.
 *
 * Dulu ditebak dari peramban lalu zona waktu, dengan cadangan bahasa Inggris.
 * Pelanggan Loka Kasir hampir semuanya di Indonesia, dan banyak HP Android di
 * sini berbahasa Inggris — tebakan itu membuat pemilik toko dan pembeli yang
 * memindai QR disambut bahasa Inggris. Bahasa Inggris tetap bisa dipilih
 * (menu bahasa, atau tombol ID/EN di halaman publik) dan pilihannya diingat.
 */
export function initialLocale(): Locale {
  return 'id'
}
