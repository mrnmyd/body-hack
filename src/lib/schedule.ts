import { PROFILE } from '../data/profile.ts'
import { addDays, daysBetween, weekdayMon0, type ISODate } from './dates.ts'

export type SessionId = 'push-a' | 'pull-a' | 'legs-a' | 'push-b' | 'pull-b' | 'legs-b' | 'rest'

/** Weekly split from docs/training-plan.md, Monday first. */
export const WEEKLY_SPLIT: readonly SessionId[] = [
  'push-a',
  'pull-a',
  'legs-a',
  'push-b',
  'pull-b',
  'legs-b',
  'rest',
]

export const SESSION_NAMES: Record<SessionId, string> = {
  'push-a': 'Push A · Chest heavy',
  'pull-a': 'Pull A · Back thickness',
  'legs-a': 'Legs A · Quads',
  'push-b': 'Push B · Upper chest',
  'pull-b': 'Pull B · Lats and width',
  'legs-b': 'Legs B · Glutes and hamstrings',
  rest: 'Rest day · 8–10k steps',
}

export function sessionFor(date: ISODate): SessionId {
  return WEEKLY_SPLIT[weekdayMon0(date)]
}

/** Day 1 is the start date. Days before the start return values below 1. */
export function dayNumber(date: ISODate, start: ISODate = PROFILE.startDate): number {
  return daysBetween(start, date) + 1
}

export function weekNumber(date: ISODate, start: ISODate = PROFILE.startDate): number {
  return Math.floor(daysBetween(start, date) / 7) + 1
}

export type Phase = {
  kind: 'ramp-up-1' | 'ramp-up-2' | 'normal' | 'deload'
  /** Caps every exercise's RPE; absent means use the plan's RPE. */
  maxRpe?: number
  /** Replaces the plan's set count for every exercise (only day 1, 14 Dec 2026, ran at 2 sets). */
  setsOverride?: number
  /** Deload: half the plan's sets, rounded up. */
  halfSets?: boolean
  cardioMin: number
  /** Diet-break week: ~2,400 kcal. Only the scheduled deload weeks carry one. */
  dietBreak?: boolean
  /** A deload started early from Train (falling strength), from this date to Sunday. */
  earlyFrom?: ISODate
}

/** Deloads (every 6–8 weeks) and diet breaks (every 8–10) line up at week 8, then every 8 weeks. */
export const DELOAD_EVERY_WEEKS = 8

export function isScheduledDeloadWeek(week: number): boolean {
  return week >= DELOAD_EVERY_WEEKS && week % DELOAD_EVERY_WEEKS === 0
}

/** The next scheduled deload and diet-break week from `date` (this week if it is one). */
export function nextDeload(date: ISODate, start: ISODate = PROFILE.startDate): { week: number; start: ISODate } {
  const week = Math.max(DELOAD_EVERY_WEEKS, Math.ceil(weekNumber(date, start) / DELOAD_EVERY_WEEKS) * DELOAD_EVERY_WEEKS)
  return { week, start: addDays(start, (week - 1) * 7) }
}

/**
 * Week 1 was planned at 2 sets per exercise. After day 1 the user chose the plan's full sets for
 * the rest of the week (decided 14 Dec 2026), keeping the RPE 7 cap. Day 1 stays at 2 sets, as it
 * was trained, so its logged session still reads as complete.
 */
const WEEK1_FULL_SETS_FROM = '2026-12-15'

const DELOAD = { kind: 'deload', maxRpe: 6, halfSets: true, cardioMin: 20 } as const

/**
 * Phase rules from docs/training-plan.md: ramp-up weeks 1–2, scheduled deload + diet-break
 * weeks, and early deloads started from Train (`earlyDeloads`: their start dates). An early
 * deload runs from its start date to that Sunday and brings no diet break.
 */
export function phaseFor(date: ISODate, opts: { earlyDeloads?: ISODate[]; start?: ISODate } = {}): Phase {
  const start = opts.start ?? PROFILE.startDate
  const week = weekNumber(date, start)
  if (week <= 1) return { kind: 'ramp-up-1', maxRpe: 7, cardioMin: 10, ...(date < WEEK1_FULL_SETS_FROM ? { setsOverride: 2 } : {}) }
  if (week === 2) return { kind: 'ramp-up-2', maxRpe: 8, cardioMin: 15 }
  if (isScheduledDeloadWeek(week)) return { ...DELOAD, dietBreak: true }
  const early = opts.earlyDeloads?.find((from) => from <= date && weekNumber(from, start) === week)
  if (early) return { ...DELOAD, earlyFrom: early }
  return { kind: 'normal', cardioMin: 20 }
}
