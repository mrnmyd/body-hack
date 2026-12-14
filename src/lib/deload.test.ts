import { describe, expect, it } from 'vitest'
import type { LoggedSet, MealLog } from '../db/db.ts'
import { addDays } from './dates.ts'
import { allMealsLogged, dayPlan, slotItems, sumMacros } from './nutrition.ts'
import { driftFor } from './progress.ts'
import { questsFor, type DayData } from './quests.ts'
import { nextDeload, phaseFor } from './schedule.ts'
import { coach, forecast, liftTrends, weighInsOf } from './stats.ts'
import { emptyWorkoutLog, prefill, resolveSession } from './training.ts'

/** Week 8, the first scheduled deload and diet break: Mon 1 Feb – Sun 7 Feb 2027. */
const W8 = '2027-02-01'
const W7_WED = '2027-01-27'

describe('deload phases', () => {
  it('makes week 8, then every 8th week, a deload with a diet break', () => {
    expect(phaseFor(W8)).toMatchObject({ kind: 'deload', maxRpe: 6, halfSets: true, cardioMin: 20, dietBreak: true })
    expect(phaseFor('2027-02-07').kind).toBe('deload')
    expect(phaseFor('2027-02-08').kind).toBe('normal')
    expect(phaseFor('2027-03-29')).toMatchObject({ kind: 'deload', dietBreak: true }) // week 16
    expect(nextDeload('2027-02-08')).toEqual({ week: 16, start: '2027-03-29' })
  })

  it('runs an early deload from its start date to that Sunday, without a diet break', () => {
    const earlyDeloads = [W7_WED]
    expect(phaseFor('2027-01-26', { earlyDeloads }).kind).toBe('normal') // the day before
    expect(phaseFor(W7_WED, { earlyDeloads })).toEqual({ kind: 'deload', maxRpe: 6, halfSets: true, cardioMin: 20, earlyFrom: W7_WED })
    expect(phaseFor('2027-01-31', { earlyDeloads }).kind).toBe('deload')
    expect(phaseFor('2027-01-31', { earlyDeloads }).dietBreak).toBeUndefined()
  })

  it('halves the sets (rounded up), caps RPE at 6 and keeps weights, 2 reps lighter, with no progression', () => {
    const deload = phaseFor(W8)
    const push = resolveSession('push-a', deload)
    expect(push.find((r) => r.slotId === 'bench-press')).toMatchObject({ sets: 2, rpe: 6 })
    expect(push.find((r) => r.slotId === 'face-pull')).toMatchObject({ sets: 1 })
    const bench = push.find((r) => r.slotId === 'bench-press')!
    const last: LoggedSet[] = [1, 2, 3].map((setNo) => ({ exerciseId: 'bench-press', setNo, weightKg: 90, reps: 8, asPlanned: true }))
    const p = prefill(bench, last, deload)
    expect(p.progression).toBeNull()
    expect(p.targets).toEqual([
      { setNo: 1, weightKg: 90, reps: 6 },
      { setNo: 2, weightKg: 90, reps: 6 },
    ])
  })
})

const meals = (date: string): MealLog[] => dayPlan(date).slots.map((s) => ({ date, slot: s.slot, items: slotItems(s, s.defaultTemplate) }))

describe('diet-break week', () => {
  it('adds the 4 pm snack and 100 g cooked rice for about 2,400 kcal', () => {
    const plan = dayPlan(W8)
    expect(plan).toMatchObject({ dietBreak: true, kcalTarget: 2400 })
    expect(plan.slots.map((s) => s.slot)).toEqual([1, 4, 2, 3])
    const day = sumMacros(meals(W8).flatMap((m) => m.items)).kcal
    expect(Math.round(day)).toBe(2390) // 1,821 + 130 rice + 439 snack
    const rice = meals(W8).find((m) => m.slot === 3)!.items.find((i) => i.foodId === 'rice')!
    expect(rice.qty).toBe(300)
    expect(Math.round(sumMacros(meals('2027-02-07').flatMap((m) => m.items)).kcal)).toBe(2124) // Sunday
    expect(dayPlan('2027-02-08').slots).toHaveLength(3)
  })

  it('needs the snack logged for all meals to count, and adds its quest', () => {
    const three = meals(W8).filter((m) => m.slot !== 4)
    expect(allMealsLogged(W8, three)).toBe(false)
    expect(allMealsLogged(W8, meals(W8))).toBe(true)
    const q = questsFor({ date: W8, meals: [] })
    expect(q.map((x) => x.id)).toContain('meal4')
    expect(q.find((x) => x.id === 'meal4')).toMatchObject({ title: 'Diet-break snack · Oats + milk + banana', hour: 16 })
    expect(q.find((x) => x.id === 'train')?.detail).toMatch(/^Deload: half sets, RPE 6 · /)
  })

  it('keeps the weight bump of a diet break out of the coach, the forecast and the drift meter', () => {
    // Steady 0.1 kg a day loss, then +1.5 kg of water in the break week.
    const days: DayData[] = Array.from({ length: 63 }, (_, i) => {
      const date = addDays('2026-12-14', i)
      const water = date >= W8 ? 1.5 : 0
      return { date, daily: { date, weightKg: 88 - i * 0.1 + water }, meals: meals(date) }
    })
    const today = '2027-02-15' // Monday after the break
    expect(coach(days, '2027-02-04', []).status).toBe('break')
    expect(coach(days, today, []).status).toBe('on-track')
    const f = forecast(weighInsOf(days), today)
    expect(f.kind === 'projected' && f.ratePerWeek).toBeCloseTo(-0.7, 1)
    expect(driftFor(days, today).reasons.some((r) => r.startsWith('7-day weight trend up'))).toBe(false)
  })

  it('leaves deload sessions out of strength trends', () => {
    const set = (date: string, kg: number): DayData => ({
      date,
      meals: [],
      workout: { ...emptyWorkoutLog(date, 'push-a'), completed: true, sets: [{ exerciseId: 'bench-press', setNo: 1, weightKg: kg, reps: 6, asPlanned: true }] },
    })
    const bench = liftTrends([set('2027-01-18', 90), set('2027-01-25', 92.5), set(W8, 80)])[0]
    expect(bench.points.map((p) => p.date)).toEqual(['2027-01-18', '2027-01-25'])
    expect(bench.falling).toBe(false)
  })
})
