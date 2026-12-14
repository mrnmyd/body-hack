import { getExercise, type Muscle } from '../data/exercises.ts'
import { FOODS } from '../data/foods.ts'
import { DIET_TARGETS, PROFILE, stepsTarget } from '../data/profile.ts'
import { PLAN_SESSIONS } from '../data/sessions.ts'
import { e1rm } from './achievements.ts'
import { addDays, daysBetween, type ISODate } from './dates.ts'
import { alcoholKcal, dayPlan, sumMacros, templateItems } from './nutrition.ts'
import { isDayKept, questsFor, type DayData } from './quests.ts'
import { phaseFor, sessionFor, weekNumber } from './schedule.ts'
import { resolveSession, setsFor } from './training.ts'
import { rollingAverage, type WeighIn } from './trend.ts'

/**
 * The Stats dashboard's maths. Everything is derived from the logs and kept here, out of
 * components, so the predictions are testable. Inputs are plan days up to and including today.
 */

/** Middle of the 76–78 kg goal range: the weight the finish date aims at. */
export const GOAL_KG = (PROFILE.goal.weightKg.min + PROFILE.goal.weightKg.max) / 2
const KCAL_PER_KG = 7700
/** The first plan week's drop is mostly water from cutting rice: it counts half in the projection. */
const WATER_WEEK_WEIGHT = 0.5

export function weighInsOf(days: DayData[]): WeighIn[] {
  return days.flatMap((d) => (d.daily?.weightKg !== undefined ? [{ date: d.date, weightKg: d.daily.weightKg }] : []))
}

/** The 7-day trend value on `date`: the latest trend point on or before it. */
export function trendAt(trend: WeighIn[], date: ISODate): number | undefined {
  return trend.findLast((t) => t.date <= date)?.weightKg
}

/** Weighted least-squares slope in kg per day. */
function slope(points: { x: number; y: number; w: number }[]): number | undefined {
  const sw = points.reduce((s, p) => s + p.w, 0)
  if (sw === 0) return undefined
  const mx = points.reduce((s, p) => s + p.w * p.x, 0) / sw
  const my = points.reduce((s, p) => s + p.w * p.y, 0) / sw
  const sxx = points.reduce((s, p) => s + p.w * (p.x - mx) ** 2, 0)
  if (sxx === 0) return undefined
  return points.reduce((s, p) => s + p.w * (p.x - mx) * (p.y - my), 0) / sxx
}

function weightedPoints(weighIns: WeighIn[], from: ISODate, to: ISODate) {
  return weighIns
    .filter((w) => w.date >= from && w.date <= to)
    .map((w) => ({ x: daysBetween(from, w.date), y: w.weightKg, w: weekNumber(w.date) <= 1 ? WATER_WEEK_WEIGHT : 1 }))
}

export type Forecast =
  | { kind: 'plan'; early: ISODate; late: ISODate }
  | { kind: 'reached'; trendKg: number }
  | { kind: 'stalled'; trendKg: number; ratePerWeek: number }
  | { kind: 'projected'; trendKg: number; ratePerWeek: number; likely: ISODate; early: ISODate; late: ISODate }

/** Projection window: the last 14 days of weigh-ins. */
export const FORECAST_DAYS = 14

/**
 * When the 7-day trend reaches the goal weight at the recent rate. Needs a week of weigh-ins
 * spread over at least 6 days; before that it falls back to the plan's 14–18 week estimate.
 * The range is the likely date at ±20% of the rate: loss usually slows near the end.
 */
export function forecast(weighIns: WeighIn[], today: ISODate): Forecast {
  const start = PROFILE.startDate
  const planned: Forecast = { kind: 'plan', early: addDays(start, 14 * 7), late: addDays(start, 18 * 7) }
  const trend = rollingAverage(weighIns.filter((w) => w.date <= today))
  const trendKg = trend.at(-1)?.weightKg
  if (trendKg === undefined) return planned
  if (trendKg <= PROFILE.goal.weightKg.max) return { kind: 'reached', trendKg }
  const pts = weightedPoints(weighIns, addDays(today, -(FORECAST_DAYS - 1)), today)
  const span = pts.length ? Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x)) : 0
  const perDay = pts.length >= 7 && span >= 6 ? slope(pts) : undefined
  if (perDay === undefined) return planned
  const ratePerWeek = perDay * 7
  if (perDay > -0.01) return { kind: 'stalled', trendKg, ratePerWeek }
  const days = (trendKg - GOAL_KG) / -perDay
  return {
    kind: 'projected',
    trendKg,
    ratePerWeek,
    likely: addDays(today, Math.round(days)),
    early: addDays(today, Math.round(days / 1.2)),
    late: addDays(today, Math.round(days / 0.8)),
  }
}

export type WeekChange = { week: number; start: ISODate; changeKg: number }

/**
 * Trend change over each finished Monday–Sunday plan week from week 2 on (week 1 is water),
 * measured end of week to end of week. A week needs a weigh-in of its own to count.
 */
export function weeklyChanges(weighIns: WeighIn[], today: ISODate): WeekChange[] {
  const trend = rollingAverage(weighIns)
  const out: WeekChange[] = []
  for (let week = 2; ; week++) {
    const start = addDays(PROFILE.startDate, (week - 1) * 7)
    const end = addDays(start, 6)
    if (end >= today) break
    const hasOwn = weighIns.some((w) => w.date >= start && w.date <= end)
    const a = trendAt(trend, addDays(start, -1))
    const b = trendAt(trend, end)
    if (hasOwn && a !== undefined && b !== undefined) out.push({ week, start, changeKg: b - a })
  }
  return out
}

export type CoachStatus = 'early' | 'on-track' | 'cut' | 'add'
export type Coach = { status: CoachStatus; headline: string; notes: string[] }

const RICE_KCAL_PER_G = FOODS.rice.per.kcal / 100
const riceGrams = (kcal: number) => Math.round(kcal / RICE_KCAL_PER_G / 5) * 5

export type LiftTrend = {
  id: string
  name: string
  points: { date: ISODate; value: number }[]
  /** What to show as the current value, e.g. "111 kg" or "7 reps". */
  label: string
  /** Two sessions in a row of falling estimated 1RM: the plan's deload trigger. */
  falling: boolean
}

/** The plan's adjustment rules on the 7-day trend, plus steps, deload and strength notes. */
export function coach(days: DayData[], today: ISODate, lifts: LiftTrend[]): Coach {
  const weighIns = weighInsOf(days)
  const changes = weeklyChanges(weighIns, today)
  const [prev, last] = changes.slice(-2)
  const loss = (c: WeekChange) => -c.changeKg
  const fmt = (kg: number) => `${kg.toFixed(1)} kg/week`
  const notes: string[] = []
  const falling = lifts.filter((l) => l.falling)

  let status: CoachStatus
  let headline: string
  const cutRoom = DIET_TARGETS.kcal - DIET_TARGETS.kcalFloor
  if (!last) {
    status = 'early'
    headline = `Week 1 is mostly water, so the first verdict comes after week 2 (${shortRange(addDays(PROFILE.startDate, 7))}). Keep ${DIET_TARGETS.kcal.toLocaleString('en-US')} kcal.`
  } else if (loss(last) > 1.1 || falling.length > 0) {
    status = 'add'
    headline =
      loss(last) > 1.1
        ? `Losing ${fmt(loss(last))}, faster than the 1.1 limit. Add 100–150 kcal: ${riceGrams(100)}–${riceGrams(150)} g more cooked rice a day.`
        : `Strength is falling on ${falling.map((l) => l.name).join(', ')}. Add 100–150 kcal (${riceGrams(100)}–${riceGrams(150)} g cooked rice).`
  } else if (prev && loss(prev) < 0.5 && loss(last) < 0.5) {
    status = 'cut'
    const cut = Math.min(150, cutRoom)
    headline = `Under 0.5 kg/week two weeks running (${fmt(loss(prev))}, then ${fmt(loss(last))}). Cut ${cut} kcal (${riceGrams(cut)} g less cooked rice) or add 2,000 steps a day.`
    if (cut < 100) notes.push(`The ${DIET_TARGETS.kcalFloor.toLocaleString('en-US')} kcal floor leaves little room to cut: add the steps instead.`)
  } else {
    status = 'on-track'
    headline = `On track. Losing ${fmt(loss(last))}, inside the 0.5–1.1 range. Keep ${DIET_TARGETS.kcal.toLocaleString('en-US')} kcal.`
  }

  // Steps over the last 7 finished days.
  const recent = days.filter((d) => d.date < today).slice(-7)
  const steps = recent.flatMap((d) => (d.daily?.steps !== undefined ? [d.daily.steps] : []))
  if (steps.length >= 3) {
    const avg = Math.round(steps.reduce((a, b) => a + b, 0) / steps.length / 100) * 100
    const target = stepsTarget(weekNumber(today))
    notes.push(
      avg >= target
        ? `Steps averaged ${avg.toLocaleString('en-US')}, at or above the ${target.toLocaleString('en-US')} target.`
        : `Steps averaged ${avg.toLocaleString('en-US')}. The target is ${target.toLocaleString('en-US')}.`,
    )
  }

  for (const l of falling) notes.push(`${l.name} fell two sessions in a row: the plan's signal for a deload week (half sets, RPE 6 max).`)

  const deload = nextDeload(today)
  notes.push(
    deload.week === weekNumber(today)
      ? `This is a deload and diet-break week: half sets, RPE 6 max, about 2,400 kcal.`
      : `Deload plus diet break due in week ${deload.week} (${shortRange(deload.start)}).`,
  )
  return { status, headline, notes }
}

/** Deloads every 6–8 weeks and diet breaks every 8–10 line up at week 8, then every 8 weeks. */
export function nextDeload(today: ISODate): { week: number; start: ISODate } {
  const week = Math.max(8, Math.ceil(weekNumber(today) / 8) * 8)
  return { week, start: addDays(PROFILE.startDate, (week - 1) * 7) }
}

function shortRange(start: ISODate): string {
  const f = (d: ISODate) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return `${f(start)}–${f(addDays(start, 6))}`
}

/** Calories eaten on a day: logged meal items plus drinks. Only days with all three meals count. */
export function intakeKcal(day: DayData): number | undefined {
  if (day.meals.length < 3) return undefined
  return sumMacros(day.meals.flatMap((m) => m.items)).kcal + alcoholKcal(day.daily?.alcohol)
}

export type Maintenance = { kcal: number; days: number; confidence: 'low' | 'medium' | 'high' }

/**
 * Maintenance learned from the energy balance over the last 28 finished days (week 1 left out):
 * average intake plus the energy of the weight lost (7,700 kcal per kg). Needs 10 fully logged
 * days and a week of weigh-ins.
 */
export function learnedMaintenance(days: DayData[], today: ISODate): Maintenance | undefined {
  const window = days.filter((d) => d.date < today && daysBetween(d.date, today) <= 28 && weekNumber(d.date) >= 2)
  const intakes = window.flatMap((d) => {
    const k = intakeKcal(d)
    return k === undefined ? [] : [k]
  })
  if (intakes.length < 10 || !window.length) return undefined
  const pts = weightedPoints(weighInsOf(window), window[0].date, window.at(-1)!.date)
  const perDay = pts.length >= 7 ? slope(pts) : undefined
  if (perDay === undefined) return undefined
  const avg = intakes.reduce((a, b) => a + b, 0) / intakes.length
  const kcal = Math.round((avg - perDay * KCAL_PER_KG) / 10) * 10
  return { kcal, days: intakes.length, confidence: intakes.length >= 21 ? 'high' : intakes.length >= 14 ? 'medium' : 'low' }
}

/** The lifts shown first; the other key lifts are behind "show all". */
export const HEADLINE_LIFTS = ['bench-press', 'pendulum-squat', 'leg-press-quad', 'pull-up']

const KEY_LIFTS = [...new Set(Object.values(PLAN_SESSIONS).flatMap((s) => s.exercises.filter((e) => e.key).map((e) => e.exerciseId)))]

/**
 * Best estimated 1RM per session for each key lift. Pull-ups (assisted) use bodyweight minus
 * assistance as the load, so dropping assistance and adding reps both show as progress.
 */
export function liftTrends(days: DayData[]): LiftTrend[] {
  const trend = rollingAverage(weighInsOf(days))
  const order = [...HEADLINE_LIFTS, ...KEY_LIFTS.filter((id) => !HEADLINE_LIFTS.includes(id))]
  return order.flatMap((id) => {
    const exercise = getExercise(id)
    const assist = exercise.loadType === 'assist'
    const sessions = days.flatMap((d) => {
      const sets = d.workout ? setsFor(d.workout, id) : []
      if (!sets.length) return []
      const bw = trendAt(trend, d.date) ?? PROFILE.start.weightKg
      const best = sets.reduce((a, s) => {
        const v = e1rm(assist ? bw - s.weightKg : s.weightKg, s.reps)
        return v > a.value ? { value: v, set: s } : a
      }, { value: -Infinity, set: sets[0] })
      return [{ date: d.date, value: best.value, set: best.set }]
    })
    if (!sessions.length) return []
    const lastBest = sessions.at(-1)!
    const label = assist
      ? lastBest.set.weightKg === 0
        ? `${lastBest.set.reps} reps`
        : `${lastBest.set.reps} reps, −${lastBest.set.weightKg} kg`
      : `${Math.round(lastBest.value)} kg`
    const v = sessions.map((s) => s.value)
    const n = v.length
    const falling = n >= 3 && v[n - 1] < v[n - 2] && v[n - 2] < v[n - 3]
    return [{ id, name: exercise.name, points: sessions.map(({ date, value }) => ({ date, value })), label, falling }]
  })
}

export const MUSCLE_GROUPS = ['Chest', 'Back', 'Quads', 'Glutes + hams', 'Shoulders', 'Arms', 'Calves', 'Core'] as const
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number]

const GROUP_OF: Record<Muscle, MuscleGroup> = {
  chest: 'Chest',
  'upper-chest': 'Chest',
  lats: 'Back',
  'upper-back': 'Back',
  quads: 'Quads',
  glutes: 'Glutes + hams',
  hamstrings: 'Glutes + hams',
  'front-delts': 'Shoulders',
  'side-delts': 'Shoulders',
  'rear-delts': 'Shoulders',
  'rotator-cuff': 'Shoulders',
  biceps: 'Arms',
  triceps: 'Arms',
  calves: 'Calves',
  core: 'Core',
}

function groupsOf(muscles: Muscle[]): MuscleGroup[] {
  return [...new Set(muscles.map((m) => GROUP_OF[m]))]
}

export type GroupSets = { group: MuscleGroup; done: number; planned: number }

/**
 * Hard sets per muscle group over one Monday–Sunday week, counted on primary muscles.
 * Logged sets count as logged; an exercise ticked done counts its planned sets.
 */
export function hardSets(days: DayData[], weekStartDate: ISODate): GroupSets[] {
  const done = new Map<MuscleGroup, number>()
  const planned = new Map<MuscleGroup, number>()
  const add = (m: Map<MuscleGroup, number>, groups: MuscleGroup[], n: number) => groups.forEach((g) => m.set(g, (m.get(g) ?? 0) + n))
  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStartDate, i)
    const sessionId = sessionFor(date)
    if (sessionId === 'rest') continue
    const phase = phaseFor(date)
    for (const rx of resolveSession(sessionId, phase)) add(planned, groupsOf(rx.exercise.muscles.primary), rx.sets)
    const log = days.find((d) => d.date === date)?.workout
    if (!log) continue
    for (const rx of resolveSession(sessionId, phase, log.swaps)) {
      const n = log.ticked.includes(rx.exercise.id) ? rx.sets : Math.min(setsFor(log, rx.exercise.id).length, rx.sets)
      add(done, groupsOf(rx.exercise.muscles.primary), n)
    }
  }
  return MUSCLE_GROUPS.map((group) => ({ group, done: done.get(group) ?? 0, planned: planned.get(group) ?? 0 }))
}

/** 0 nothing done · 1 some · 2 half or more · 3 kept (counts for the streak) · 4 every quest. */
export type AdherenceLevel = 0 | 1 | 2 | 3 | 4

export type AdherenceDay = { date: ISODate; level: AdherenceLevel; done: number; total: number }

export function adherenceLevel(day: DayData): AdherenceDay {
  const quests = questsFor(day)
  const done = quests.filter((q) => q.done).length
  const total = quests.length
  const level: AdherenceLevel = done === total ? 4 : isDayKept(quests) ? 3 : done / total >= 0.5 ? 2 : done > 0 ? 1 : 0
  return { date: day.date, level, done, total }
}

/** Protein the day's plan gives with its default meals (Sunday's is lower by design). */
export function plannedProtein(date: ISODate, alcoholNight = false): number {
  return sumMacros(dayPlan(date).slots.flatMap((s) => templateItems(s.defaultTemplate, { alcoholNight }))).proteinG
}

export type Totals = { sessions: { done: number; due: number }; protein: { hit: number; days: number } }

/**
 * Sessions done of those due so far (today counts once done) and days whose logged protein
 * reached 95% of that day's plan, over finished days.
 */
export function totals(days: DayData[], today: ISODate): Totals {
  const training = days.filter((d) => sessionFor(d.date) !== 'rest' && (d.date < today || d.workout?.completed))
  const finished = days.filter((d) => d.date < today)
  const hit = finished.filter((d) => {
    if (d.meals.length < 3) return false
    const protein = sumMacros(d.meals.flatMap((m) => m.items)).proteinG
    return protein >= 0.95 * plannedProtein(d.date, !!d.daily?.alcohol)
  })
  return {
    sessions: { done: training.filter((d) => d.workout?.completed).length, due: training.length },
    protein: { hit: hit.length, days: finished.length },
  }
}
