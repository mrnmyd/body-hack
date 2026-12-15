import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback } from 'react'
import type { MealSlot } from '../data/meals.ts'
import { addDays, type ISODate } from '../lib/dates.ts'
import { weekStart } from '../lib/nutrition.ts'
import { db, type DailyLog, type MealItem, type MealLog } from './db.ts'

/** The day's daily log and meals, plus the rest of its Monday–Sunday week of daily logs. */
export function useDay(date: ISODate) {
  const data = useLiveQuery(async () => {
    const start = weekStart(date)
    const [daily, meals, week] = await Promise.all([
      db.dailyLogs.get(date),
      db.meals.where('date').equals(date).toArray(),
      db.dailyLogs.where('date').between(start, addDays(start, 6), true, true).toArray(),
    ])
    return { daily, meals, week }
  }, [date])

  const updateDaily = useCallback(
    (change: (log: DailyLog) => DailyLog) =>
      db.transaction('rw', db.dailyLogs, async () => {
        const existing = await db.dailyLogs.get(date)
        await db.dailyLogs.put(change(existing ?? { date }))
      }),
    [date],
  )

  const saveMeal = useCallback(
    (slot: MealSlot, templateId: string | undefined, items: MealItem[]) =>
      // Keyed by [date+slot], so put replaces the slot's meal.
      db.meals.put({ date, slot, templateId, items } satisfies MealLog),
    [date],
  )

  /** Changes a logged meal's items against the stored value, so rapid taps never use stale numbers. */
  const updateMeal = useCallback(
    (slot: MealSlot, change: (items: MealItem[]) => MealItem[]) =>
      db.transaction('rw', db.meals, async () => {
        const existing = await db.meals.get([date, slot])
        if (existing) await db.meals.put({ ...existing, items: change(existing.items) })
      }),
    [date],
  )

  const removeMeal = useCallback((slot: MealSlot) => db.meals.delete([date, slot]), [date])

  return {
    loading: data === undefined,
    daily: data?.daily ?? { date },
    meals: data?.meals ?? [],
    week: data?.week ?? [],
    updateDaily,
    saveMeal,
    updateMeal,
    removeMeal,
  }
}
