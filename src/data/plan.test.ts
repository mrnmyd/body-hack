import { describe, expect, it } from 'vitest'
import { EXERCISES, getExercise } from './exercises.ts'
import { PLAN_SESSIONS } from './sessions.ts'

const allExercises = Object.values(EXERCISES)
const allPrescriptions = Object.values(PLAN_SESSIONS).flatMap((s) => s.exercises)

describe('plan data', () => {
  it('uses each exercise key as its id', () => {
    for (const [key, ex] of Object.entries(EXERCISES)) expect(ex.id).toBe(key)
  })

  it('only swaps to exercises that exist', () => {
    for (const ex of allExercises) {
      for (const swap of 'swaps' in ex ? ex.swaps : []) expect(() => getExercise(swap.to)).not.toThrow()
    }
  })

  it('has valid rep ranges', () => {
    for (const p of allPrescriptions) {
      expect(p.repMin).toBeLessThanOrEqual(p.repMax)
      expect(p.sets).toBeGreaterThan(0)
    }
  })

  // Injury rules from docs/training-plan.md
  it('contains no overhead pressing, dips, upright rows, back squats or barbell rows', () => {
    const banned = /overhead press|shoulder press|\bohp\b|dip|upright row|back squat|bent-over|barbell row/i
    for (const ex of allExercises) expect(ex.name).not.toMatch(banned)
  })

  it('caps the RDL at 80 kg', () => {
    expect(getExercise('rdl').maxLoadKg).toBe(80)
  })

  it('matches the hard-set totals in the plan', () => {
    const totals = Object.fromEntries(
      Object.values(PLAN_SESSIONS).map((s) => [s.id, s.exercises.reduce((n, p) => n + p.sets, 0)]),
    )
    expect(totals).toEqual({ 'push-a': 19, 'pull-a': 20, 'legs-a': 19, 'push-b': 19, 'pull-b': 20, 'legs-b': 18 })
  })

  it('gives every session at least one key lift and some rehab or core work in prep', () => {
    for (const s of Object.values(PLAN_SESSIONS)) {
      expect(s.exercises.some((p) => p.key)).toBe(true)
      expect(s.prep.length).toBeGreaterThan(0)
    }
  })
})
