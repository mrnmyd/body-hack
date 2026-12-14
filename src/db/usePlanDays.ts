import { useLiveQuery } from 'dexie-react-hooks'
import { daysBetween, type ISODate } from '../lib/dates.ts'
import { weekStart } from '../lib/nutrition.ts'
import { phaseFor } from '../lib/schedule.ts'
import { planDays } from '../lib/progress.ts'
import type { DayData } from '../lib/quests.ts'
import { db, type MealLog } from './db.ts'

/**
 * Every plan day up to `today`, joined across the daily, meal, workout and measurement tables.
 * A single user logs a few rows a day, so loading all of it stays small for years.
 */
export function usePlanDays(today: ISODate): DayData[] | undefined {
  return useLiveQuery(async () => {
    const [dailies, meals, workouts, measurements, deloads] = await Promise.all([
      db.dailyLogs.toArray(),
      db.mealLogs.toArray(),
      db.workoutLogs.toArray(),
      db.measurements.orderBy('date').toArray(),
      db.deloads.toArray(),
    ])
    const earlyDeloads = deloads.map((d) => d.from)
    const daily = new Map(dailies.map((d) => [d.date, d]))
    const workout = new Map(workouts.map((w) => [w.date, w]))
    const mealsByDate = new Map<ISODate, MealLog[]>()
    for (const m of meals) mealsByDate.set(m.date, [...(mealsByDate.get(m.date) ?? []), m])
    // Before the plan starts there are no plan days, but today still needs its quests.
    const dates = planDays(today)
    if (!dates.includes(today)) dates.push(today)
    return dates.map((date) => ({
      date,
      daily: daily.get(date),
      meals: mealsByDate.get(date) ?? [],
      workout: workout.get(date),
      phase: phaseFor(date, { earlyDeloads }),
      checkIn: measurements.findLast((m) => m.date <= date && daysBetween(weekStart(date), m.date) >= 0),
    }))
  }, [today])
}
