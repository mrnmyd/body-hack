import { Dexie, type EntityTable } from 'dexie'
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
  alcoholDrinks?: number
  notes?: string
}

export type LoggedSet = {
  exerciseId: string
  setNo: number
  weightKg: number
  reps: number
  rpe?: number
  /** True when logged by "as planned" (one tap or Finish session) rather than edited. */
  asPlanned: boolean
}

export type WorkoutLog = {
  id?: number
  date: ISODate
  sessionId: SessionId
  sets: LoggedSet[]
  /** Accessory exercises ticked done without per-set numbers. */
  ticked: string[]
  shoulderPain?: 'fine' | 'hurts'
  swaps: Record<string, string>
  cardioMin?: number
  completed: boolean
}

export type MealItem = { food: string; grams: number; kcal: number; proteinG: number; fatG: number; carbsG: number }

export type MealLog = {
  id?: number
  date: ISODate
  slot: 1 | 2 | 3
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
  }
}

export const db = new BodyHackDB()
