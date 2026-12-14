import { Dexie, type EntityTable } from 'dexie'
import type { Macros } from '../data/foods.ts'
import type { MealSlot } from '../data/meals.ts'
import type { ISODate } from '../lib/dates.ts'
import type { SessionId } from '../lib/schedule.ts'

/**
 * All data lives on the device (no backend). Keep every table exportable as JSON:
 * backup/restore and Google Drive sync rely on it.
 * Schema strings list only indexed fields; other fields are stored but not indexed.
 */

export type DailyLog = {
  date: ISODate
  weightKg?: number
  steps?: number
  sleepHours?: number
  waterL?: number
  creatine?: boolean
  /** Present = an alcohol night (planned exception, max 1 per week). */
  alcohol?: Alcohol
  notes?: string
}

export type Alcohol = { pegs: number; beers: number }

export type LoggedSet = {
  exerciseId: string
  /** 1-based. */
  setNo: number
  /** For `assist` exercises: kg of assistance (0 = bodyweight). */
  weightKg: number
  reps: number
  rpe?: number
  /** True when logged as pre-filled (one tap or Finish session) rather than edited. */
  asPlanned: boolean
}

export type WorkoutLog = {
  id?: number
  date: ISODate
  sessionId: SessionId
  sets: LoggedSet[]
  /** Exercises ticked done without per-set numbers (no known weight yet). */
  ticked: string[]
  /** Exercises skipped because they hurt and had no swap left. */
  skipped: string[]
  /** Keyed by the plan's exercise id (the slot), not the swap. */
  painChecks: Record<string, 'hurts'>
  /** Plan exercise id → exercise done instead today. */
  swaps: Record<string, string>
  prepDone: boolean
  cardioMin?: number
  completed: boolean
}

/** Macros are a snapshot at logging time, so later changes to the food table don't rewrite history. */
export type MealItem = { foodId: string; qty: number } & Macros

/** One per date and slot. */
export type MealLog = {
  id?: number
  date: ISODate
  slot: MealSlot
  templateId?: string
  items: MealItem[]
}

export type Measurement = {
  date: ISODate
  waistIn?: number
  neckIn?: number
  chestIn?: number
  bicepsIn?: number
  thighsIn?: number
  biaBodyFatPct?: number
}

export type ProgressPhoto = {
  id?: number
  date: ISODate
  pose: 'front' | 'side' | 'back'
  blob: Blob
}

/** A deload started early from Train because strength fell; runs from `from` to that Sunday. */
export type EarlyDeload = {
  from: ISODate
}

export type GameEvent = {
  id?: number
  date: ISODate
  kind: string
  xp: number
}

export class BodyHackDB extends Dexie {
  dailyLogs!: EntityTable<DailyLog, 'date'>
  workoutLogs!: EntityTable<WorkoutLog, 'id'>
  mealLogs!: EntityTable<MealLog, 'id'>
  measurements!: EntityTable<Measurement, 'date'>
  photos!: EntityTable<ProgressPhoto, 'id'>
  gameEvents!: EntityTable<GameEvent, 'id'>
  deloads!: EntityTable<EarlyDeload, 'from'>

  constructor(name = 'bodyhack') {
    super(name)
    this.version(1).stores({
      dailyLogs: 'date',
      workoutLogs: '++id, date, sessionId',
      mealLogs: '++id, date, [date+slot]',
      measurements: 'date',
      photos: '++id, date',
      gameEvents: '++id, date, kind',
    })
    // v2 (deload weeks): early deloads started from Train.
    this.version(2).stores({ deloads: 'from' })
  }
}

export const db = new BodyHackDB()
