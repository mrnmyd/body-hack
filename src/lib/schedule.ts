import { PROFILE } from '../data/profile.ts'
import { daysBetween, weekdayMon0, type ISODate } from './dates.ts'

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
  kind: 'ramp-up-1' | 'ramp-up-2' | 'normal'
  /** Caps every exercise's RPE; absent means use the plan's RPE. */
  maxRpe?: number
  /** Replaces the plan's set count for every exercise (week 1 does 2 sets). */
  setsOverride?: number
  cardioMin: number
}

/** Ramp-up rules from docs/training-plan.md. Deload and diet-break phases come later. */
export function phaseFor(date: ISODate, start: ISODate = PROFILE.startDate): Phase {
  const week = weekNumber(date, start)
  if (week <= 1) return { kind: 'ramp-up-1', maxRpe: 7, setsOverride: 2, cardioMin: 10 }
  if (week === 2) return { kind: 'ramp-up-2', maxRpe: 8, cardioMin: 15 }
  return { kind: 'normal', cardioMin: 20 }
}
