import { describe, expect, it } from 'vitest'
import { rollingAverage } from './trend.ts'

describe('rollingAverage', () => {
  it('averages the trailing 7 calendar days', () => {
    const entries = [88, 87, 86, 85, 84, 83, 82, 81].map((weightKg, i) => ({
      date: `2026-12-${String(14 + i).padStart(2, '0')}`,
      weightKg,
    }))
    const avg = rollingAverage(entries)
    expect(avg[0].weightKg).toBe(88)
    expect(avg[6].weightKg).toBeCloseTo(85)
    expect(avg[7].weightKg).toBeCloseTo(84) // day 1 has dropped out of the window
  })

  it('skips missing days instead of filling them', () => {
    const avg = rollingAverage([
      { date: '2026-12-14', weightKg: 88 },
      { date: '2026-12-20', weightKg: 86 },
      { date: '2026-12-21', weightKg: 85 },
    ])
    expect(avg[1].weightKg).toBeCloseTo(87)
    expect(avg[2].weightKg).toBeCloseTo(85.5)
  })

  it('sorts unsorted input', () => {
    const avg = rollingAverage([
      { date: '2026-12-15', weightKg: 86 },
      { date: '2026-12-14', weightKg: 88 },
    ])
    expect(avg.map((e) => e.date)).toEqual(['2026-12-14', '2026-12-15'])
  })
})
