import { daysBetween, type ISODate } from './dates.ts'

export type WeighIn = { date: ISODate; weightKg: number }

/**
 * Trailing average over the last `windowDays` calendar days ending on each weigh-in.
 * Missing days are skipped, not filled, so the average uses whatever was logged in the window.
 */
export function rollingAverage(entries: WeighIn[], windowDays = 7): WeighIn[] {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date))
  return sorted.map((entry) => {
    const window = sorted.filter((e) => {
      const age = daysBetween(e.date, entry.date)
      return age >= 0 && age < windowDays
    })
    const avg = window.reduce((sum, e) => sum + e.weightKg, 0) / window.length
    return { date: entry.date, weightKg: avg }
  })
}
