/** Batas atas kelipatan belanja, sama dengan validasi server. */
export const MAX_EARN_STEP = 100_000_000

/**
 * Poin dasar sebuah belanja, dibulatkan ke bawah per kelipatan — rumus yang
 * sama dengan server: belanja 149.000 dengan 1 poin per 50.000 = 2 poin.
 */
export function earnedPoints(spend: number, step: number, pointsPerStep: number): number {
  if (step < 1 || spend <= 0 || pointsPerStep <= 0) return 0
  return Math.floor(spend / step) * pointsPerStep
}

/**
 * Belanja untuk simulasi: Rp50.000, atau dua kali kelipatan bila kelipatannya
 * besar — simulasi yang selalu "0 poin" tidak menjelaskan apa-apa.
 */
export function simulatedSpend(step: number): number {
  return step > 25_000 ? step * 2 : 50_000
}
