import { getExercise, type Exercise, type ExerciseId, type Swap } from '../data/exercises.ts'
import { PLAN_SESSIONS, type PlanSession, type Rpe } from '../data/sessions.ts'
import type { LoggedSet, WorkoutLog } from '../db/db.ts'
import type { ISODate } from './dates.ts'
import type { Phase } from './schedule.ts'

/** One exercise slot of today's session, after swaps and the phase rules are applied. */
export type ResolvedExercise = {
  /** The plan's exercise id for this slot; stays the same when swapped. */
  slotId: ExerciseId
  exercise: Exercise
  swappedFrom?: Exercise
  sets: number
  repMin: number
  repMax: number
  rpe?: Rpe
  restSec: number
  key: boolean
}

export function emptyWorkoutLog(date: ISODate, sessionId: PlanSession['id']): WorkoutLog {
  return { date, sessionId, sets: [], ticked: [], skipped: [], painChecks: {}, swaps: {}, prepDone: false, completed: false }
}

export function capRpe(rpe: Rpe | undefined, max: number | undefined): Rpe | undefined {
  if (rpe === undefined || max === undefined) return rpe
  if (typeof rpe === 'number') return Math.min(rpe, max)
  const lo = Math.min(rpe[0], max)
  const hi = Math.min(rpe[1], max)
  return lo === hi ? lo : [lo, hi]
}

export function rpeLabel(rpe: Rpe | undefined): string | null {
  if (rpe === undefined) return null
  return typeof rpe === 'number' ? `RPE ${rpe}` : `RPE ${rpe[0]}–${rpe[1]}`
}

function swapEntry(slot: Exercise, toId: string): Swap | undefined {
  return slot.swaps?.find((s) => s.to === toId)
}

/** The next swap to try when the exercise done in this slot hurts, or undefined if none is left. */
export function nextSwap(slotId: ExerciseId, currentId: string): Swap | undefined {
  const swaps = getExercise(slotId).swaps ?? []
  if (currentId === slotId) return swaps[0]
  const i = swaps.findIndex((s) => s.to === currentId)
  return i >= 0 ? swaps[i + 1] : undefined
}

export function resolveSession(
  sessionId: PlanSession['id'],
  phase: Phase,
  swaps: Record<string, string> = {},
): ResolvedExercise[] {
  return PLAN_SESSIONS[sessionId].exercises.map((p) => {
    const slot = getExercise(p.exerciseId)
    const currentId = swaps[p.exerciseId]
    const swap = currentId ? swapEntry(slot, currentId) : undefined
    const exercise = swap ? getExercise(swap.to) : slot
    const rx = swap?.prescription
    return {
      slotId: p.exerciseId,
      exercise,
      swappedFrom: swap ? slot : undefined,
      sets: phase.setsOverride ?? (phase.halfSets ? Math.ceil((rx?.sets ?? p.sets) / 2) : (rx?.sets ?? p.sets)),
      repMin: rx?.repMin ?? p.repMin,
      repMax: rx?.repMax ?? p.repMax,
      rpe: capRpe(p.rpe, phase.maxRpe),
      restSec: p.restSec,
      key: p.key ?? false,
    }
  })
}

/** Sets from the most recent earlier session that included this exercise, in set order. */
export function lastPerformance(history: WorkoutLog[], exerciseId: string): LoggedSet[] {
  const byDateDesc = [...history].sort((a, b) => b.date.localeCompare(a.date))
  for (const log of byDateDesc) {
    const sets = log.sets.filter((s) => s.exerciseId === exerciseId)
    if (sets.length) return sets.sort((a, b) => a.setNo - b.setNo)
  }
  return []
}

export type SetTarget = { setNo: number; weightKg?: number; reps: number }

export type Prefill = {
  targets: SetTarget[]
  /** `up`: weight goes up today. `capped`: progression is due but the load cap stops it. */
  progression: 'up' | 'capped' | null
  last: LoggedSet[]
}

/**
 * Double progression (docs/training-plan.md): when every set last time reached the top of the
 * rep range, add weight (or remove assistance) and drop back to the bottom of the range.
 * Not applied in ramp-up week 1, which is for finding working weights, or in a deload.
 * A deload keeps the weights and aims 2 reps lower: RPE 6 instead of 8 leaves 2 more in reserve.
 */
/** RPE 6 instead of 8 at last session's weight: 2 more reps in reserve. */
const deloadReps = (phase: Phase, reps: number) => (phase.kind === 'deload' ? Math.max(1, reps - 2) : reps)

export function prefill(rx: ResolvedExercise, last: LoggedSet[], phase: Phase): Prefill {
  const { exercise, sets, repMin, repMax } = rx
  if (!last.length) {
    return {
      targets: Array.from({ length: sets }, (_, i) => ({ setNo: i + 1, reps: repMin })),
      progression: null,
      last,
    }
  }

  const assist = exercise.loadType === 'assist'
  const cap = (kg: number) => (exercise.maxLoadKg === undefined ? kg : Math.min(kg, exercise.maxLoadKg))
  const due = phase.kind !== 'ramp-up-1' && phase.kind !== 'deload' && last.every((s) => s.reps >= repMax)

  let progression: Prefill['progression'] = null
  let progressedWeight: number | undefined
  if (due) {
    const weights = last.map((s) => s.weightKg)
    const best = assist ? Math.min(...weights) : Math.max(...weights)
    const next = assist ? Math.max(0, best - exercise.incrementKg) : cap(best + exercise.incrementKg)
    if (next !== best) {
      progression = 'up'
      progressedWeight = next
    } else if (!assist) {
      progression = 'capped'
    }
  }

  const targets = Array.from({ length: sets }, (_, i) => {
    const prev = last[i] ?? last[last.length - 1]
    if (progressedWeight !== undefined) return { setNo: i + 1, weightKg: progressedWeight, reps: repMin }
    return { setNo: i + 1, weightKg: cap(prev.weightKg), reps: deloadReps(phase, Math.min(prev.reps, repMax)) }
  })
  return { targets, progression, last }
}

/**
 * Targets for sets not logged yet follow the weight actually used earlier today, so changing
 * set 1 carries over to sets 2 and 3.
 */
export function liveTargets(targets: SetTarget[], loggedToday: LoggedSet[]): SetTarget[] {
  const latest = [...loggedToday].sort((a, b) => b.setNo - a.setNo)[0]
  if (!latest) return targets
  return targets.map((t) => (t.setNo > latest.setNo ? { ...t, weightKg: latest.weightKg } : t))
}

export function setsFor(log: WorkoutLog, exerciseId: string): LoggedSet[] {
  return log.sets.filter((s) => s.exerciseId === exerciseId).sort((a, b) => a.setNo - b.setNo)
}

export function isExerciseDone(log: WorkoutLog, rx: ResolvedExercise): boolean {
  const id = rx.exercise.id
  return log.ticked.includes(id) || log.skipped.includes(rx.slotId) || setsFor(log, id).length >= rx.sets
}

/** Logs every set of an exercise at its targets, or ticks it when the weight isn't known yet. */
export function completeExercise(log: WorkoutLog, rx: ResolvedExercise, targets: SetTarget[]): WorkoutLog {
  const id = rx.exercise.id
  const logged = setsFor(log, id)
  const live = liveTargets(targets, logged)
  const missing = live.filter((t) => !logged.some((s) => s.setNo === t.setNo))
  if (missing.some((t) => t.weightKg === undefined)) {
    return log.ticked.includes(id) ? log : { ...log, ticked: [...log.ticked, id] }
  }
  const added: LoggedSet[] = missing.map((t) => ({
    exerciseId: id,
    setNo: t.setNo,
    weightKg: t.weightKg!,
    reps: t.reps,
    asPlanned: true,
  }))
  return { ...log, sets: [...log.sets, ...added] }
}

/** "Finish session → Yes, log it all": everything left is logged as planned. */
export function finishSession(
  log: WorkoutLog,
  exercises: ResolvedExercise[],
  targetsBySlot: Record<string, SetTarget[]>,
  cardioMin: number,
): WorkoutLog {
  let next = log
  for (const rx of exercises) {
    if (!isExerciseDone(next, rx)) next = completeExercise(next, rx, targetsBySlot[rx.slotId] ?? [])
  }
  return { ...next, prepDone: true, cardioMin: next.cardioMin ?? cardioMin, completed: true }
}

/** Reports a painful exercise: swaps to the next option, or skips the slot when none is left. */
export function reportPain(log: WorkoutLog, rx: ResolvedExercise): WorkoutLog {
  const swap = nextSwap(rx.slotId, rx.exercise.id)
  const painChecks = { ...log.painChecks, [rx.slotId]: 'hurts' as const }
  if (swap) return { ...log, painChecks, swaps: { ...log.swaps, [rx.slotId]: swap.to } }
  return { ...log, painChecks, skipped: [...new Set([...log.skipped, rx.slotId])] }
}

/** Undoes reportPain for the slot: back to the plan's exercise. */
export function clearPain(log: WorkoutLog, slotId: string): WorkoutLog {
  const painChecks = { ...log.painChecks }
  const swaps = { ...log.swaps }
  delete painChecks[slotId]
  delete swaps[slotId]
  return { ...log, painChecks, swaps, skipped: log.skipped.filter((id) => id !== slotId) }
}

export function formatKg(kg: number): string {
  return Number.isInteger(kg) ? String(kg) : kg.toFixed(kg * 10 === Math.round(kg * 10) ? 1 : 2)
}

export function formatLoad(kg: number | undefined, exercise: Exercise): string {
  if (kg === undefined) return '— kg'
  if (exercise.loadType === 'assist') return kg === 0 ? 'Bodyweight' : `${formatKg(kg)} kg assist`
  return `${formatKg(kg)} kg`
}

/** YouTube's search results for an exercise. On a phone the link opens the YouTube app when it's installed. */
export function youtubeSearchUrl(exerciseName: string) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(exerciseName)}`
}
