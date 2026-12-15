import { afterEach, describe, expect, it } from 'vitest'
import { backupCounts, BackupError, exportBackup, parseBackup, restoreBackup } from './backup.ts'
import { BodyHackDB } from './db.ts'

const dbs: BodyHackDB[] = []
function freshDb() {
  const d = new BodyHackDB(`backup-test-${dbs.length}-${Math.random()}`)
  dbs.push(d)
  return d
}
afterEach(async () => {
  await Promise.all(dbs.splice(0).map((d) => d.delete()))
})

describe('backup', () => {
  it('round-trips every table, photos included, through JSON', async () => {
    const source = freshDb()
    await source.dailyLogs.put({ date: '2026-12-14', weightKg: 88.2, alcohol: { pegs: 1, beers: 0 } })
    await source.measurements.put({ date: '2026-12-20', waistIn: 36.5, neckIn: 16 })
    await source.workouts.add({
      date: '2026-12-14',
      sessionId: 'push-a',
      sets: [{ exerciseId: 'bench-press', setNo: 1, weightKg: 80, reps: 8, asPlanned: true }],
      ticked: [],
      skipped: [],
      painChecks: {},
      swaps: {},
      prepDone: true,
      completed: true,
    })
    await source.progressPhotos.add({ date: '2026-12-20', pose: 'front', blob: new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'image/jpeg' }) })

    const json = JSON.stringify(await exportBackup(source, new Date('2026-12-20T10:00:00Z')))
    const file = parseBackup(json, source)
    expect(file.exportedAt).toBe('2026-12-20T10:00:00.000Z')
    expect(backupCounts(file)).toMatchObject({ dailyLogs: 1, workouts: 1, measurements: 1, progressPhotos: 1, meals: 0 })

    const target = freshDb()
    await target.dailyLogs.put({ date: '2027-01-01', weightKg: 99 }) // replaced, not merged
    await restoreBackup(file, target)

    // The exported rows carry no sync fields (realmId, owner); the target's addon adds its own.
    expect(JSON.parse(json).tables.dailyLogs).toEqual([{ date: '2026-12-14', weightKg: 88.2, alcohol: { pegs: 1, beers: 0 } }])
    const days = await target.dailyLogs.toArray()
    expect(days).toHaveLength(1)
    expect(days[0]).toMatchObject({ date: '2026-12-14', weightKg: 88.2, alcohol: { pegs: 1, beers: 0 } })
    expect(await target.measurements.get('2026-12-20')).toMatchObject({ date: '2026-12-20', waistIn: 36.5, neckIn: 16 })
    expect((await target.workouts.toArray())[0].sets[0].weightKg).toBe(80)
    const [photo] = await target.progressPhotos.toArray()
    expect(photo.pose).toBe('front')
    expect(photo.blob.type).toBe('image/jpeg')
    expect([...new Uint8Array(await photo.blob.arrayBuffer())]).toEqual([1, 2, 3, 250])
  })

  it('restores a file from before cloud sync (old table names, numeric ids)', async () => {
    const d = freshDb()
    const old = {
      app: 'bodyhack',
      schemaVersion: 2,
      exportedAt: '2026-12-13T10:00:00.000Z',
      tables: {
        dailyLogs: [{ date: '2026-12-14', weightKg: 88.2 }],
        workoutLogs: [{ id: 1, date: '2026-12-14', sessionId: 'push-a', sets: [], ticked: [], skipped: [], painChecks: {}, swaps: {}, prepDone: true, completed: true }],
        mealLogs: [{ id: 7, date: '2026-12-14', slot: 1, templateId: 'oats-eggs', items: [] }],
        measurements: [],
        photos: [{ id: 3, date: '2026-12-20', pose: 'side', image: 'data:image/jpeg;base64,AQID' }],
        gameEvents: [],
        deloads: [],
      },
    }
    const file = parseBackup(JSON.stringify(old), d)
    expect(backupCounts(file)).toMatchObject({ dailyLogs: 1, workouts: 1, meals: 1, progressPhotos: 1 })
    await restoreBackup(file, d)
    expect(await d.workouts.get('2026-12-14')).not.toHaveProperty('id')
    expect(await d.meals.get(['2026-12-14', 1])).toMatchObject({ date: '2026-12-14', slot: 1, templateId: 'oats-eggs', items: [] })
    const photo = await d.progressPhotos.get(['2026-12-20', 'side'])
    expect([...new Uint8Array(await photo!.blob.arrayBuffer())]).toEqual([1, 2, 3])
  })

  it('rejects files that are not BodyHack backups', () => {
    const d = freshDb()
    expect(() => parseBackup('not json', d)).toThrow(BackupError)
    expect(() => parseBackup('{"app":"other"}', d)).toThrow('not a BodyHack backup')
    expect(() => parseBackup(JSON.stringify({ app: 'bodyhack', schemaVersion: 99, tables: {} }), d)).toThrow('newer version')
    expect(() => parseBackup(JSON.stringify({ app: 'bodyhack', schemaVersion: 1, tables: { dailyLogs: 'x' } }), d)).toThrow('damaged')
  })
})
