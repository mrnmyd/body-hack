import { PROFILE } from '../data/profile.ts'
import type { Measurement } from '../db/db.ts'
import { navyBodyFatMale } from './bodyFat.ts'
import { daysBetween, weekdayMon0, type ISODate } from './dates.ts'

/**
 * The Journey map: 12 one-point stages from 22% to 10% body fat. Stages clear on the US Navy
 * estimate from check-in measurements only (never the BIA scale), so the map moves at the
 * Sunday check-ins, not with daily weight noise.
 */

export type AchievementRef =
  | 'kg-2'
  | 'waist-35'
  | 'pullups-8'
  | 'sub-80'
  | 'ten-percent'

export type Stage = {
  n: number
  name: string
  /** Body fat % at the start of the stage; the stage clears at `toPct`. */
  fromPct: number
  toPct: number
  text: string
  /** The stage's boss challenge, an achievement. It never blocks the stage from clearing. */
  boss?: AchievementRef
}

const DEFS: [string, string, AchievementRef?][] = [
  ['Wake-up Call', 'Back to six sessions a week. The plan starts here.'],
  ['Rice Rebellion', 'Rice down to about 200 g a day. Boss: the first 2 kg off the 7-day trend.', 'kg-2'],
  ['The Grind', 'No novelty left, just reps. Showing up is the whole game.'],
  ['Iron Will', 'Keep the weight on the bar while the fat comes off.'],
  ['Waist Breaker', 'Boss: waist under 35 in at a check-in.', 'waist-35'],
  ['Pull-up Pact', 'Boss: 8 clean pull-ups at bodyweight.', 'pullups-8'],
  ['Halfway Peak', 'A deload and diet break usually land around here. They count as progress.'],
  ['Sub-80', 'Boss: 7-day trend under 80 kg.', 'sub-80'],
  ['Ab Hint', 'Upper abs start to show in good light.'],
  ['Shadow Lines', 'Waist-to-height ratio heads under 0.48.'],
  ['Final Cut', 'Loss slows here. Trust the trend, not single days.'],
  ['Ten Percent', 'Final boss: 10% body fat. Then a new quest: maintenance.', 'ten-percent'],
]

export const STAGES: Stage[] = DEFS.map(([name, text, boss], i) => ({
  n: i + 1,
  name,
  fromPct: 22 - i,
  toPct: 21 - i,
  text,
  boss,
}))

export const START_BODY_FAT = navyBodyFatMale(PROFILE.heightCm, PROFILE.start.waistIn, PROFILE.start.neckIn)

/** Navy body fat for a check-in, if it has both waist and neck. */
export function bodyFatOf(m: Measurement | undefined): number | undefined {
  return m?.waistIn && m.neckIn ? navyBodyFatMale(PROFILE.heightCm, m.waistIn, m.neckIn) : undefined
}

export type BodyFatPoint = { date: ISODate; pct: number }

/** Navy estimates for every check-in with waist and neck, oldest first. */
export function bodyFatHistory(measurements: Measurement[]): BodyFatPoint[] {
  return [...measurements]
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((m) => {
      const pct = bodyFatOf(m)
      return pct === undefined ? [] : [{ date: m.date, pct }]
    })
}

/** The latest estimate, or the one from the starting measurements. */
export function currentBodyFat(history: BodyFatPoint[]): number {
  return history.at(-1)?.pct ?? START_BODY_FAT
}

export type StageStatus = Stage & { cleared: boolean; clearedOn?: ISODate; current: boolean }

/**
 * Every stage with its status. A stage is cleared once the current estimate is at or below its
 * end; `clearedOn` is the first check-in that got there. The current stage is the first not cleared
 * (none once 10% is reached).
 */
export function stagesFor(history: BodyFatPoint[]): StageStatus[] {
  const now = currentBodyFat(history)
  let currentFound = false
  return STAGES.map((s) => {
    const cleared = now <= s.toPct
    const current = !cleared && !currentFound
    if (current) currentFound = true
    return { ...s, cleared, current, clearedOn: cleared ? history.find((p) => p.pct <= s.toPct)?.date : undefined }
  })
}

/** 0 at 22%, 1 at 10%: how lean the avatar is drawn. */
export function leanness(bodyFatPct: number): number {
  const first = STAGES[0].fromPct
  const goal = STAGES.at(-1)!.toPct
  return Math.min(1, Math.max(0, (first - bodyFatPct) / (first - goal)))
}

/** Progress photos every 2 weeks (front, side, back). */
export const PHOTO_EVERY_DAYS = 14

export type CheckInStatus = {
  /** This Monday–Sunday week's check-in, if done. */
  thisWeek?: Measurement
  /** Days until Sunday (0 on Sunday). */
  daysToSunday: number
  photosDue: boolean
  /** Days until photos are due again, when not due. */
  photosInDays?: number
}

export function checkInStatus(today: ISODate, measurements: Measurement[], photoDates: ISODate[]): CheckInStatus {
  const weekday = weekdayMon0(today)
  const thisWeek = [...measurements]
    .sort((a, b) => a.date.localeCompare(b.date))
    .findLast((m) => m.date <= today && daysBetween(m.date, today) <= weekday)
  const lastPhoto = [...photoDates].sort().findLast((d) => d <= today)
  const since = lastPhoto === undefined ? undefined : daysBetween(lastPhoto, today)
  const photosDue = since === undefined || since >= PHOTO_EVERY_DAYS - 1
  return { thisWeek, daysToSunday: 6 - weekday, photosDue, photosInDays: photosDue ? undefined : PHOTO_EVERY_DAYS - since! }
}
