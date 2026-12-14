import { describe, expect, it } from 'vitest'
import type { LoggedSet, MealLog, WorkoutLog } from '../db/db.ts'
import { addDays } from './dates.ts'
import { sumMacros, templateItems } from './nutrition.ts'
import { planDays } from './progress.ts'
import type { DayData } from './quests.ts'
import {
  adherenceLevel,
  coach,
  forecast,
  hardSets,
  intakeKcal,
  learnedMaintenance,
  liftTrends,
  totals,
  weeklyChanges,
  weighInsOf,
} from './stats.ts'
import { nextDeload } from './schedule.ts'
import { emptyWorkoutLog } from './training.ts'

const MON = '2026-12-14'

const meals = (date: string): MealLog[] =>
  ([1, 2, 3] as const).map((slot) => ({ date, slot, items: templateItems(slot === 1 ? 'oats-eggs' : slot === 2 ? 'eggs-banana' : 'chicken-soya') }))
const DAY_KCAL = sumMacros(meals(MON).flatMap((m) => m.items)).kcal

/** Plan days up to `today`, with a weigh-in from `weight(i)` and optionally all meals logged. */
function days(today: string, weight: (i: number) => number | undefined, withMeals = false): DayData[] {
  return planDays(today).map((date, i) => {
    const w = weight(i)
    return { date, daily: w === undefined ? undefined : { date, weightKg: w }, meals: withMeals ? meals(date) : [] }
  })
}

describe('forecast', () => {
  it("falls back to the plan's 14–18 weeks without enough weigh-ins", () => {
    expect(forecast([], MON)).toEqual({ kind: 'plan', early: '2027-03-22', late: '2027-04-19' })
    const few = weighInsOf(days('2026-12-17', () => 88))
    expect(forecast(few, '2026-12-17').kind).toBe('plan')
  })

  it('projects the finish from the last 14 days of weigh-ins', () => {
    const today = '2027-01-10' // day 28
    const d = days(today, (i) => 88 - i * 0.1) // 0.7 kg a week
    const f = forecast(weighInsOf(d), today)
    expect(f.kind).toBe('projected')
    if (f.kind !== 'projected') return
    expect(f.ratePerWeek).toBeCloseTo(-0.7, 5)
    // Trend 85.6 (average of the last 7 days) to 77 kg at 0.1 kg a day: 86 days.
    expect(f.trendKg).toBeCloseTo(85.6, 5)
    expect(f.likely).toBe(addDays(today, 86))
    expect(f.early < f.likely && f.likely < f.late).toBe(true)
  })

  it('says stalled when not losing, and reached inside the goal range', () => {
    const flat = days('2027-01-10', () => 86)
    expect(forecast(weighInsOf(flat), '2027-01-10')).toMatchObject({ kind: 'stalled', trendKg: 86 })
    const done = days('2027-01-10', () => 77.5)
    expect(forecast(weighInsOf(done), '2027-01-10').kind).toBe('reached')
  })
})

describe('weekly adjustment', () => {
  it('measures finished weeks from week 2, end of week to end of week', () => {
    const d = days('2027-01-04', (i) => 88 - i * 0.1)
    const changes = weeklyChanges(weighInsOf(d), '2027-01-04')
    expect(changes.map((c) => c.week)).toEqual([2, 3])
    expect(changes[0].changeKg).toBeCloseTo(-0.7, 5)
  })

  it('waits for week 2 before giving a verdict', () => {
    const d = days('2026-12-18', (i) => 88 - i * 0.2)
    expect(coach(d, '2026-12-18', []).status).toBe('early')
  })

  it('is on track between 0.5 and 1.1 kg a week', () => {
    const d = days('2027-01-05', (i) => 88 - i * 0.1)
    expect(coach(d, '2027-01-05', [])).toMatchObject({ status: 'on-track', headline: expect.stringMatching(/Losing 0\.7 kg\/week/) })
  })

  it('cuts, never below the floor, after two slow weeks', () => {
    const d = days('2027-01-05', (i) => 88 - i * 0.05)
    const c = coach(d, '2027-01-05', [])
    expect(c.status).toBe('cut')
    expect(c.headline).toMatch(/Cut 100 kcal \(75 g less cooked rice\) or add 2,000 steps/)
  })

  it('adds calories when losing faster than 1.1 kg a week', () => {
    const d = days('2027-01-05', (i) => 88 - i * 0.2)
    expect(coach(d, '2027-01-05', [])).toMatchObject({ status: 'add', headline: expect.stringMatching(/Add 100–150 kcal/) })
  })

  it('schedules the deload and diet break at week 8, then every 8 weeks', () => {
    expect(nextDeload(MON)).toEqual({ week: 8, start: '2027-02-01' })
    expect(nextDeload('2027-02-03')).toEqual({ week: 8, start: '2027-02-01' })
    expect(nextDeload('2027-02-08').week).toBe(16)
    expect(coach(days(MON, () => 88), MON, []).notes.at(-1)).toBe('Deload plus diet break due in week 8 (1 Feb–7 Feb).')
  })
})

describe('learnedMaintenance', () => {
  it('needs 10 fully logged days after week 1', () => {
    expect(learnedMaintenance(days('2026-12-28', (i) => 88 - i * 0.1, true), '2026-12-28')).toBeUndefined()
  })

  it('is intake plus the energy of the weight lost', () => {
    const today = '2027-01-18'
    const d = days(today, (i) => 88 - i * 0.1, true)
    expect(intakeKcal(d[0])).toBeCloseTo(DAY_KCAL, 5)
    const m = learnedMaintenance(d, today)!
    // 0.1 kg a day × 7,700 = 770 kcal a day on top of what was eaten.
    expect(m.kcal).toBe(Math.round((DAY_KCAL + 770) / 10) * 10)
    expect(m.days).toBe(28)
    expect(m.confidence).toBe('high')
  })
})

const set = (exerciseId: string, weightKg: number, reps: number, setNo = 1): LoggedSet => ({ exerciseId, setNo, weightKg, reps, asPlanned: true })
const workout = (date: string, sets: LoggedSet[], extra: Partial<WorkoutLog> = {}): WorkoutLog => ({
  ...emptyWorkoutLog(date, 'push-a'),
  sets,
  completed: true,
  ...extra,
})

describe('liftTrends', () => {
  it('tracks the best estimated 1RM per session and flags two drops in a row', () => {
    const dates = [MON, '2026-12-21', '2026-12-28']
    const d: DayData[] = dates.map((date, i) => ({ date, meals: [], workout: workout(date, [set('bench-press', 90 - i * 2.5, 6), set('bench-press', 80, 8, 2)]) }))
    const [bench] = liftTrends(d)
    expect(bench.id).toBe('bench-press')
    expect(bench.points.map((p) => Math.round(p.value * 10) / 10)).toEqual([108, 105, 102])
    expect(bench.label).toBe('102 kg')
    expect(bench.falling).toBe(true)
  })

  it('reads pull-ups as bodyweight minus assistance', () => {
    const d: DayData[] = [{ date: MON, daily: { date: MON, weightKg: 88 }, meals: [], workout: workout(MON, [set('pull-up', 20, 8)]) }]
    const pull = liftTrends(d).find((l) => l.id === 'pull-up')!
    expect(pull.label).toBe('8 reps, −20 kg')
    expect(pull.points[0].value).toBeCloseTo(68 * (1 + 8 / 30), 5)
  })
})

describe('hardSets', () => {
  it('counts logged and ticked sets against the plan, by primary muscle group', () => {
    const week2 = '2026-12-21'
    const log = workout(week2, [set('bench-press', 80, 8), set('bench-press', 80, 8, 2), set('bench-press', 80, 8, 3)], { ticked: ['pec-deck'] })
    const groups = hardSets([{ date: week2, meals: [], workout: log }], week2)
    const chest = groups.find((g) => g.group === 'Chest')!
    expect(chest.done).toBe(6) // 3 bench + 3 pec deck
    expect(chest.planned).toBeGreaterThan(chest.done)
    expect(groups.find((g) => g.group === 'Quads')).toMatchObject({ done: 0 })
  })
})

describe('adherence', () => {
  it('grades a day from nothing to every quest', () => {
    expect(adherenceLevel({ date: MON, meals: [] }).level).toBe(0)
    expect(adherenceLevel({ date: MON, meals: meals(MON) }).level).toBe(1)
  })

  it("totals sessions due so far and protein against each day's own plan", () => {
    const d: DayData[] = planDays('2026-12-16').map((date) => ({ date, meals: meals(date), workout: date === MON ? workout(MON, []) : undefined }))
    expect(totals(d, '2026-12-16')).toEqual({ sessions: { done: 1, due: 2 }, protein: { hit: 2, days: 2 } })
  })
})
