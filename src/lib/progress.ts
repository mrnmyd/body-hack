import { PROFILE } from '../data/profile.ts'
import { addDays, daysBetween, type ISODate } from './dates.ts'
import { isDayKept, questsFor, xpForDay, type DayData } from './quests.ts'
import { allMealsLogged } from './nutrition.ts'
import { phaseFor, sessionFor, SESSION_NAMES } from './schedule.ts'
import { rollingAverage } from './trend.ts'

/** Cumulative XP needed to reach a level: 0, 100, 300, 600 … (level 8 at 2,800). */
export function xpToReach(level: number): number {
  return 50 * level * (level - 1)
}

export function levelFor(xp: number) {
  let level = 1
  while (xpToReach(level + 1) <= xp) level++
  return { level, xp, levelStart: xpToReach(level), nextAt: xpToReach(level + 1) }
}

/** Every date from the start of the plan through `today`. */
export function planDays(today: ISODate, start: ISODate = PROFILE.startDate): ISODate[] {
  const n = daysBetween(start, today)
  return Array.from({ length: Math.max(0, n + 1) }, (_, i) => addDays(start, i))
}

export type Streak = {
  current: number
  best: number
  shields: number
  shieldUsedOn: ISODate[]
  /** The streak at the end of each day counted (an unfinished today is left out). */
  history: { date: ISODate; current: number }[]
}

const SHIELD_EVERY = 7
const MAX_SHIELDS = 2

/**
 * Days kept in a row. Every 7 kept days in a row earn a shield (max 2), which covers one missed
 * day instead of resetting the streak. Today never breaks the streak: it counts once kept.
 */
export function streakFor(days: DayData[], today: ISODate): Streak {
  let current = 0
  let best = 0
  let run = 0
  let shields = 0
  const shieldUsedOn: ISODate[] = []
  const history: Streak['history'] = []
  for (const day of days) {
    const kept = isDayKept(questsFor(day))
    if (day.date === today && !kept) break
    if (kept) {
      current++
      run++
      if (run % SHIELD_EVERY === 0) shields = Math.min(MAX_SHIELDS, shields + 1)
    } else if (shields > 0) {
      shields--
      shieldUsedOn.push(day.date)
      run = 0
    } else {
      current = 0
      run = 0
    }
    best = Math.max(best, current)
    history.push({ date: day.date, current })
  }
  return { current, best, shields, shieldUsedOn, history }
}

export function totalXp(days: DayData[]): number {
  return days.reduce((n, d) => n + xpForDay(questsFor(d)), 0)
}

export type Drift = { level: 'steady' | 'watch' | 'drifting'; reasons: string[] }

/**
 * Early warning for drift, the pattern behind the 2025 regain: missed sessions, logging gaps
 * and a rising weight trend. Looks at completed days only, never today.
 */
export function driftFor(days: DayData[], today: ISODate): Drift {
  const past = days.filter((d) => d.date < today)
  const last7 = past.slice(-7)
  const last3 = past.slice(-3)
  const reasons: string[] = []

  const missed = last7.filter((d) => sessionFor(d.date) !== 'rest' && !d.workout?.completed)
  if (missed.length) {
    const names = missed.map((d) => SESSION_NAMES[sessionFor(d.date)].split(' · ')[0])
    reasons.push(`Missed ${missed.length === 1 ? names[0] : `${missed.length} sessions`} in the last 7 days`)
  }

  const unlogged = last3.filter((d) => !allMealsLogged(d.date, d.meals))
  if (last3.length === 3 && unlogged.length >= 2) reasons.push(`Meals not fully logged on ${unlogged.length} of the last 3 days`)

  if (last3.length === 3 && last3.every((d) => d.daily?.weightKg === undefined)) reasons.push('No weigh-in for 3 days')

  const weighIns = past.flatMap((d) => (d.daily?.weightKg !== undefined ? [{ date: d.date, weightKg: d.daily.weightKg }] : []))
  const trend = rollingAverage(weighIns)
  const latest = trend.at(-1)
  const weekAgo = latest && [...trend].reverse().find((t) => daysBetween(t.date, latest.date) >= 7)
  // A diet break puts water weight on and takes it off again: not drift.
  const recentBreak = past.slice(-14).some((d) => (d.phase ?? phaseFor(d.date)).dietBreak)
  if (latest && weekAgo && !recentBreak && latest.weightKg - weekAgo.weightKg > 0.3) {
    reasons.push(`7-day weight trend up ${(latest.weightKg - weekAgo.weightKg).toFixed(1)} kg in a week`)
  }

  return { level: reasons.length === 0 ? 'steady' : reasons.length === 1 ? 'watch' : 'drifting', reasons }
}
