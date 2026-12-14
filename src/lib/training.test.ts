import { describe, expect, it } from 'vitest'
import type { LoggedSet, WorkoutLog } from '../db/db.ts'
import { phaseFor } from './schedule.ts'
import {
  capRpe,
  clearPain,
  completeExercise,
  emptyWorkoutLog,
  finishSession,
  formatLoad,
  isExerciseDone,
  lastPerformance,
  liveTargets,
  prefill,
  reportPain,
  resolveSession,
} from './training.ts'

const WEEK1 = phaseFor('2026-12-14')
const WEEK2 = phaseFor('2026-12-21')
const NORMAL = phaseFor('2027-01-04')

const set = (exerciseId: string, setNo: number, weightKg: number, reps: number): LoggedSet => ({
  exerciseId,
  setNo,
  weightKg,
  reps,
  asPlanned: false,
})

const pushA = (phase = NORMAL, swaps = {}) => resolveSession('push-a', phase, swaps)
const bench = (phase = NORMAL) => pushA(phase)[0]

describe('resolveSession', () => {
  it('uses the plan as written in a normal week', () => {
    const [b] = pushA()
    expect(b).toMatchObject({ slotId: 'bench-press', sets: 3, repMin: 5, repMax: 8, rpe: 8, restSec: 180, key: true })
  })

  it('applies ramp-up week 1: 2 sets everywhere on day 1 only, RPE capped at 7 all week', () => {
    const session = pushA(WEEK1)
    expect(session.every((e) => e.sets === 2)).toBe(true)
    expect(session[0].rpe).toBe(7)
    const pullA = resolveSession('pull-a', phaseFor('2026-12-15'))
    expect(pullA[0]).toMatchObject({ sets: 3, rpe: 7 })
  })

  it('caps RPE ranges', () => {
    expect(capRpe([8, 9], 8)).toBe(8)
    expect(capRpe([7, 8], 7.5)).toEqual([7, 7.5])
    expect(capRpe(undefined, 7)).toBeUndefined()
  })

  it("applies a swap and the swap's own prescription", () => {
    const [rdl] = resolveSession('legs-b', NORMAL, { rdl: 'back-extension-45' })
    expect(rdl.exercise.id).toBe('back-extension-45')
    expect(rdl.swappedFrom?.id).toBe('rdl')
    expect(rdl).toMatchObject({ slotId: 'rdl', sets: 3, repMin: 12, repMax: 15 })
  })
})

describe('prefill', () => {
  it('has no weights and bottom-of-range reps the first time', () => {
    const p = prefill(bench(WEEK1), [], WEEK1)
    expect(p.targets).toEqual([
      { setNo: 1, reps: 5 },
      { setNo: 2, reps: 5 },
    ])
    expect(p.progression).toBeNull()
  })

  it('repeats last session when the top of the range was not reached', () => {
    const last = [set('bench-press', 1, 92.5, 8), set('bench-press', 2, 92.5, 7), set('bench-press', 3, 92.5, 6)]
    const p = prefill(bench(), last, NORMAL)
    expect(p.progression).toBeNull()
    expect(p.targets.map((t) => [t.weightKg, t.reps])).toEqual([
      [92.5, 8],
      [92.5, 7],
      [92.5, 6],
    ])
  })

  it('adds weight and drops to the bottom of the range when every set hit the top', () => {
    const last = [1, 2, 3].map((n) => set('bench-press', n, 92.5, 8))
    const p = prefill(bench(), last, NORMAL)
    expect(p.progression).toBe('up')
    expect(p.targets.every((t) => t.weightKg === 95 && t.reps === 5)).toBe(true)
  })

  it('progresses in ramp-up week 2 but not in week 1', () => {
    const last = [1, 2].map((n) => set('bench-press', n, 80, 8))
    expect(prefill(bench(WEEK1), last, WEEK1).progression).toBeNull()
    expect(prefill(bench(WEEK2), last, WEEK2).progression).toBe('up')
  })

  it('fills extra sets from the last set (week 1 had 2 sets, now 3)', () => {
    const last = [set('bench-press', 1, 90, 7), set('bench-press', 2, 87.5, 6)]
    expect(prefill(bench(), last, NORMAL).targets[2]).toEqual({ setNo: 3, weightKg: 87.5, reps: 6 })
  })

  it('never goes above the RDL cap of 80 kg', () => {
    const [rdl] = resolveSession('legs-b', NORMAL)
    const atCap = [1, 2, 3].map((n) => set('rdl', n, 80, 10))
    const p = prefill(rdl, atCap, NORMAL)
    expect(p.progression).toBe('capped')
    expect(p.targets.every((t) => t.weightKg === 80)).toBe(true)

    const nearCap = [1, 2, 3].map((n) => set('rdl', n, 78.75, 10))
    expect(prefill(rdl, nearCap, NORMAL).targets[0].weightKg).toBe(80)
  })

  it('removes assistance for pull-ups, down to bodyweight', () => {
    const [pullUp] = resolveSession('pull-b', NORMAL)
    expect(prefill(pullUp, [1, 2, 3].map((n) => set('pull-up', n, 10, 8)), NORMAL).targets[0].weightKg).toBe(5)
    const p = prefill(pullUp, [1, 2, 3].map((n) => set('pull-up', n, 0, 8)), NORMAL)
    expect(p.progression).toBeNull()
    expect(p.targets[0].weightKg).toBe(0)
  })
})

describe('lastPerformance', () => {
  it('finds the most recent session with the exercise', () => {
    const logs: WorkoutLog[] = [
      { ...emptyWorkoutLog('2026-12-14', 'push-a'), sets: [set('bench-press', 1, 80, 8)] },
      { ...emptyWorkoutLog('2026-12-15', 'pull-a'), sets: [set('lat-pulldown', 1, 50, 10)] },
      { ...emptyWorkoutLog('2026-12-21', 'push-a'), sets: [set('bench-press', 2, 85, 6), set('bench-press', 1, 85, 7)] },
    ]
    expect(lastPerformance(logs, 'bench-press').map((s) => s.reps)).toEqual([7, 6])
    expect(lastPerformance(logs, 'pec-deck')).toEqual([])
  })
})

describe('liveTargets', () => {
  it('carries an edited weight forward to the remaining sets', () => {
    const targets = [1, 2, 3].map((setNo) => ({ setNo, weightKg: 95, reps: 5 }))
    const live = liveTargets(targets, [set('bench-press', 1, 92.5, 6)])
    expect(live.map((t) => t.weightKg)).toEqual([95, 92.5, 92.5])
  })
})

describe('session completion', () => {
  const log = emptyWorkoutLog('2027-01-04', 'push-a')

  it('logs every set of an exercise as planned when weights are known', () => {
    const rx = pushA()[2] // pec deck
    const next = completeExercise(log, rx, [1, 2, 3].map((setNo) => ({ setNo, weightKg: 45, reps: 12 })))
    expect(next.sets).toHaveLength(3)
    expect(next.sets.every((s) => s.asPlanned && s.weightKg === 45)).toBe(true)
    expect(isExerciseDone(next, rx)).toBe(true)
  })

  it('ticks an exercise when the weight is not known yet', () => {
    const rx = pushA()[2]
    const next = completeExercise(log, rx, [1, 2, 3].map((setNo) => ({ setNo, reps: 12 })))
    expect(next.sets).toHaveLength(0)
    expect(next.ticked).toEqual(['pec-deck'])
    expect(isExerciseDone(next, rx)).toBe(true)
  })

  it('finishes the session: fills only what is missing, keeps edited sets', () => {
    const exercises = pushA()
    const started = { ...log, sets: [set('bench-press', 1, 95, 7)] }
    const targets = Object.fromEntries(
      exercises.map((rx) => [rx.slotId, Array.from({ length: rx.sets }, (_, i) => ({ setNo: i + 1, weightKg: 20, reps: 10 }))]),
    )
    const done = finishSession(started, exercises, targets, 20)
    expect(done.completed).toBe(true)
    expect(done.prepDone).toBe(true)
    expect(done.cardioMin).toBe(20)
    const benchSets = done.sets.filter((s) => s.exerciseId === 'bench-press')
    expect(benchSets.map((s) => s.weightKg)).toEqual([95, 95, 95]) // edited weight carried forward
    expect(benchSets[0].asPlanned).toBe(false)
    expect(exercises.every((rx) => isExerciseDone(done, rx))).toBe(true)
  })
})

describe('pain reports', () => {
  const log = emptyWorkoutLog('2027-01-04', 'push-a')

  it('walks the swap chain: bench → neutral DB press → machine press → skip', () => {
    let next = reportPain(log, pushA()[0])
    expect(next.swaps).toEqual({ 'bench-press': 'db-press-neutral' })
    next = reportPain(next, pushA(NORMAL, next.swaps)[0])
    expect(next.swaps['bench-press']).toBe('machine-chest-press')
    next = reportPain(next, pushA(NORMAL, next.swaps)[0])
    expect(next.skipped).toEqual(['bench-press'])
    expect(isExerciseDone(next, pushA(NORMAL, next.swaps)[0])).toBe(true)
  })

  it('skips an exercise with no swap, and undo restores the plan', () => {
    const incline = pushA()[1]
    const hurt = reportPain(log, incline)
    expect(hurt.skipped).toEqual(['incline-machine-press'])
    expect(clearPain(hurt, 'incline-machine-press')).toEqual(log)
  })
})

describe('formatLoad', () => {
  it('formats weights and assistance', () => {
    const [pullUp] = resolveSession('pull-b', NORMAL)
    expect(formatLoad(92.5, bench().exercise)).toBe('92.5 kg')
    expect(formatLoad(0, pullUp.exercise)).toBe('Bodyweight')
    expect(formatLoad(10, pullUp.exercise)).toBe('10 kg assist')
    expect(formatLoad(undefined, bench().exercise)).toBe('— kg')
  })
})
