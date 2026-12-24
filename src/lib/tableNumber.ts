/**
 * Nomor meja untuk kalimat yang sudah berawalan "Meja".
 *
 * Banyak toko menamai mejanya "Meja 4", sehingga awalan itu tertulis dua kali.
 */
export function tableNumber(name: string): string {
  const trimmed = name.trim()
  return (trimmed.replace(/^(?:meja|table)[\s.:-]+(?=\S)/i, '') || trimmed).toUpperCase()
}
