import { useLocaleStore } from '@/store/localeStore'

/**
 * Bahasa halaman publik ikut pilihan pengunjung. `t()` membaca keadaan modul,
 * jadi halaman publik memanggil hook ini di paling atas supaya ikut dirender
 * ulang saat tombol ID/EN ditekan — tanpa memasang ulang halamannya (isian
 * formulir yang setengah jalan tidak hilang).
 */
export function usePublicLocale() {
  return useLocaleStore((s) => s.locale)
}
