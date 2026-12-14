import { afterEach, describe, expect, it } from 'vitest'
import { BodyHackDB } from './db.ts'

describe('BodyHackDB', () => {
  const db = new BodyHackDB('bodyhack-test')
  afterEach(() => db.delete({ disableAutoOpen: false }))

  it('stores daily logs keyed by date', async () => {
    await db.dailyLogs.put({ date: '2026-12-14', weightKg: 88.2 })
    await db.dailyLogs.put({ date: '2026-12-14', weightKg: 88.0, steps: 4200 })
    const log = await db.dailyLogs.get('2026-12-14')
    expect(log).toEqual({ date: '2026-12-14', weightKg: 88.0, steps: 4200 })
  })

  it('finds a meal by date and slot', async () => {
    await db.mealLogs.add({ date: '2026-12-14', slot: 1, items: [] })
    await db.mealLogs.add({ date: '2026-12-14', slot: 3, items: [] })
    const meal = await db.mealLogs.where({ date: '2026-12-14', slot: 3 }).first()
    expect(meal?.slot).toBe(3)
  })
})
