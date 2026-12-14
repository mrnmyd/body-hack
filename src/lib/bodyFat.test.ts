import { describe, expect, it } from 'vitest'
import { navyBodyFatMale, waistToHeight } from './bodyFat.ts'

describe('navyBodyFatMale', () => {
  it('matches the intake estimate of ~21% for the starting measurements', () => {
    expect(navyBodyFatMale(179, 37, 16)).toBeCloseTo(21.0, 1)
  })

  it('falls as the waist shrinks', () => {
    expect(navyBodyFatMale(179, 36, 16)).toBeLessThan(navyBodyFatMale(179, 37, 16))
  })

  it('rejects a waist that is not larger than the neck', () => {
    expect(() => navyBodyFatMale(179, 16, 16)).toThrow(RangeError)
  })
})

describe('waistToHeight', () => {
  it('gives ~0.525 at the start (intake rounds to 0.52)', () => {
    expect(waistToHeight(37, 179)).toBeCloseTo(0.525, 3)
  })
})
