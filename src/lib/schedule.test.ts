import { describe, expect, it } from 'vitest'
import { dayNumber, phaseFor, sessionFor, weekNumber } from './schedule.ts'

describe('schedule', () => {
  it('starts on Monday 14 Dec 2026 with Push A', () => {
    expect(dayNumber('2026-12-14')).toBe(1)
    expect(sessionFor('2026-12-14')).toBe('push-a')
  })

  it('follows the weekly split, Sunday rest', () => {
    expect(sessionFor('2026-12-19')).toBe('legs-b')
    expect(sessionFor('2026-12-20')).toBe('rest')
    expect(sessionFor('2027-01-04')).toBe('push-a')
  })

  it('applies the ramp-up weeks', () => {
    // Week 1: RPE 7 and full sets, except day 1, which was trained at 2 sets.
    expect(phaseFor('2026-12-14')).toMatchObject({ kind: 'ramp-up-1', setsOverride: 2, maxRpe: 7, cardioMin: 10 })
    expect(phaseFor('2026-12-15')).toEqual({ kind: 'ramp-up-1', maxRpe: 7, cardioMin: 10 })
    expect(phaseFor('2026-12-20')).toEqual({ kind: 'ramp-up-1', maxRpe: 7, cardioMin: 10 })
    expect(phaseFor('2026-12-21')).toMatchObject({ kind: 'ramp-up-2', maxRpe: 8 })
    expect(phaseFor('2026-12-28').kind).toBe('normal')
  })

  it('counts days and weeks across the year boundary', () => {
    expect(dayNumber('2027-01-04')).toBe(22)
    expect(weekNumber('2027-01-04')).toBe(4)
  })
})
