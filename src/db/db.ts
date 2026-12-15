import { Dexie, type EntityTable, type Table } from 'dexie'
import dexieCloud from 'dexie-cloud-addon'
import { answerCloudDialogs, CLOUD_URL, cloudOptions } from './cloud.ts'
import type { Macros } from '../data/foods.ts'
import type { MealSlot } from '../data/meals.ts'
import type { ISODate } from '../lib/dates.ts'
import type { SessionId } from '../lib/schedule.ts'

/**
 * All data lives on the device and syncs to Dexie Cloud once signed in (src/db/cloud.ts).
 * Keep every table exportable as JSON: the backup file relies on it.
 * Synced tables need string (or compound) primary keys, never auto-increment: each record is keyed
 * by what it is (a date, a date and slot), so the same day logged on two devices merges.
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

/** One per date. */
export type WorkoutLog = {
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

/** One per date and pose. */
export type ProgressPhoto = {
  date: ISODate
  pose: 'front' | 'side' | 'back'
  blob: Blob
}

/** A deload started early from Train because strength fell; runs from `from` to that Sunday. */
export type EarlyDeload = {
  from: ISODate
}

export class BodyHackDB extends Dexie {
  dailyLogs!: EntityTable<DailyLog, 'date'>
  workouts!: EntityTable<WorkoutLog, 'date'>
  meals!: Table<MealLog, [ISODate, MealLog['slot']]>
  measurements!: EntityTable<Measurement, 'date'>
  progressPhotos!: Table<ProgressPhoto, [ISODate, ProgressPhoto['pose']]>
  deloads!: EntityTable<EarlyDeload, 'from'>

  constructor(name = 'bodyhack') {
    super(name, { addons: [dexieCloud] })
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
    // v3 (cloud sync): Dexie Cloud can't sync auto-increment keys, so these tables move to natural keys.
    this.version(3)
      .stores({ workouts: 'date, sessionId', meals: '[date+slot], date', progressPhotos: '[date+pose], date' })
      .upgrade(async (tx) => {
        const strip = <T extends { id?: unknown }>({ id: _id, ...rest }: T) => rest
        await tx.table('workouts').bulkPut((await tx.table('workoutLogs').toArray()).map(strip))
        await tx.table('meals').bulkPut((await tx.table('mealLogs').toArray()).map(strip))
        await tx.table('progressPhotos').bulkPut((await tx.table('photos').toArray()).map(strip))
      })
    // v4: drop the old tables, and gameEvents, which was never used.
    this.version(4).stores({ workoutLogs: null, mealLogs: null, photos: null, gameEvents: null })
  }
}

export const db = new BodyHackDB()

// Without a database URL (local dev, tests) the app is local-only: the addon stays idle.
if (CLOUD_URL) {
  db.cloud.configure(cloudOptions(CLOUD_URL))
  answerCloudDialogs(db)
}
