import { describe, expect, it } from 'vitest'
import { earnedPoints, simulatedSpend } from './loyaltyRates'

describe('loyaltyRates', () => {
  it('membulatkan ke bawah per kelipatan', () => {
    expect(earnedPoints(15_900, 1_000, 1)).toBe(15)
    expect(earnedPoints(149_000, 50_000, 1)).toBe(2)
    expect(earnedPoints(49_999, 50_000, 3)).toBe(0)
  })

  it('simulasi tidak pernah di bawah kelipatan', () => {
    expect(simulatedSpend(1_000)).toBe(50_000)
    expect(simulatedSpend(100_000)).toBe(200_000)
  })
})
