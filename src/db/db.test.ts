import { afterEach, describe, expect, it } from 'vitest'
import { Dexie } from 'dexie'
import { BodyHackDB } from './db.ts'

describe('BodyHackDB', () => {
  const db = new BodyHackDB('bodyhack-test')
  afterEach(() => db.delete({ disableAutoOpen: false }))

  it('stores daily logs keyed by date', async () => {
    await db.dailyLogs.put({ date: '2026-12-14', weightKg: 88.2 })
    await db.dailyLogs.put({ date: '2026-12-14', weightKg: 88.0, steps: 4200 })
    const log = await db.dailyLogs.get('2026-12-14')
    // toMatchObject: the sync addon adds realmId and owner to every record.
    expect(log).toMatchObject({ date: '2026-12-14', weightKg: 88.0, steps: 4200 })
  })

  it('finds a meal by date and slot', async () => {
    await db.meals.add({ date: '2026-12-14', slot: 1, items: [] })
    await db.meals.add({ date: '2026-12-14', slot: 3, items: [] })
    const meal = await db.meals.where({ date: '2026-12-14', slot: 3 }).first()
    expect(meal?.slot).toBe(3)
  })

  it('upgrades a pre-sync database: rows move to the natural-key tables, old tables go', async () => {
    const name = 'bodyhack-upgrade-test'
    const old = new Dexie(name)
    old.version(2).stores({
      dailyLogs: 'date',
      workoutLogs: '++id, date, sessionId',
      mealLogs: '++id, date, [date+slot]',
      measurements: 'date',
      photos: '++id, date',
      gameEvents: '++id, date, kind',
      deloads: 'from',
    })
    await old.table('dailyLogs').put({ date: '2026-12-14', weightKg: 88.2 })
    await old.table('workoutLogs').add({ date: '2026-12-14', sessionId: 'push-a', sets: [], completed: true })
    await old.table('mealLogs').bulkAdd([
      { date: '2026-12-14', slot: 1, items: [] },
      { date: '2026-12-14', slot: 3, items: [] },
    ])
    await old.table('photos').add({ date: '2026-12-20', pose: 'front', blob: new Blob([new Uint8Array([9])]) })
    old.close()

    const upgraded = new BodyHackDB(name)
    try {
      expect(await upgraded.dailyLogs.get('2026-12-14')).toMatchObject({ date: '2026-12-14', weightKg: 88.2 })
      const workout = await upgraded.workouts.get('2026-12-14')
      expect(workout).toMatchObject({ date: '2026-12-14', sessionId: 'push-a', sets: [], completed: true })
      expect(workout).not.toHaveProperty('id')
      expect(await upgraded.meals.where('date').equals('2026-12-14').count()).toBe(2)
      expect((await upgraded.progressPhotos.get(['2026-12-20', 'front']))?.pose).toBe('front')
      const names = upgraded.tables.map((t) => t.name)
      expect(names).toEqual(expect.arrayContaining(['dailyLogs', 'workouts', 'meals', 'measurements', 'progressPhotos', 'deloads']))
      for (const gone of ['workoutLogs', 'mealLogs', 'photos', 'gameEvents']) expect(names).not.toContain(gone)
    } finally {
      await upgraded.delete()
    }
  })
})
