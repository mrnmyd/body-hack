import { afterEach, describe, expect, it } from 'vitest'
import { FakeDrive } from '../test/fakeDrive.ts'
import { BodyHackDB } from './db.ts'
import { driveClient } from './drive.ts'
import { DriveConflict, pushToDrive, restoreFromDrive } from './driveSync.ts'

const dbs: BodyHackDB[] = []
function freshDb() {
  const d = new BodyHackDB(`drive-test-${Math.random()}`)
  dbs.push(d)
  return d
}
afterEach(async () => {
  await Promise.all(dbs.splice(0).map((d) => d.delete()))
})

const photo = (bytes: number[]) => new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })

describe('Drive sync', () => {
  it('pushes data and photos, and restores them on a new phone', async () => {
    const drive = new FakeDrive()
    const api = driveClient('test-token', drive.fetch)
    const phone = freshDb()
    await phone.dailyLogs.put({ date: '2027-01-04', weightKg: 86.4 })
    await phone.measurements.put({ date: '2027-01-03', waistIn: 36.25, neckIn: 16 })
    await phone.photos.add({ date: '2027-01-03', pose: 'front', blob: photo([1, 2, 250, 13, 10]) })

    const state = await pushToDrive(api, {}, { database: phone })
    expect(state.dataFileId).toBeDefined()
    const names = [...drive.files.values()].map((f) => f.name).sort()
    expect(names).toEqual(['BodyHack', 'bodyhack-2027-01-03-front.jpg', 'bodyhack-data.json'])
    // Photos are separate files, not inside the data file.
    const data = JSON.parse(new TextDecoder().decode([...drive.files.values()].find((f) => f.name === 'bodyhack-data.json')!.bytes))
    expect(data.tables.photos).toEqual([])

    const newPhone = freshDb()
    const { state: restored, summary } = await restoreFromDrive(api, newPhone)
    expect(summary).toMatchObject({ dailyLogs: 1, measurements: 1, photos: 1 })
    expect(restored.dataFileId).toBe(state.dataFileId)
    expect(await newPhone.dailyLogs.get('2027-01-04')).toEqual({ date: '2027-01-04', weightKg: 86.4 })
    const [p] = await newPhone.photos.toArray()
    expect(p).toMatchObject({ date: '2027-01-03', pose: 'front' })
    expect([...new Uint8Array(await p.blob.arrayBuffer())]).toEqual([1, 2, 250, 13, 10])
  })

  it('re-uploads only the data file when photos are unchanged, and a photo when it was retaken', async () => {
    const drive = new FakeDrive()
    const api = driveClient('test-token', drive.fetch)
    const phone = freshDb()
    const id = await phone.photos.add({ date: '2027-01-03', pose: 'front', blob: photo([1, 2, 3]) })
    let state = await pushToDrive(api, {}, { database: phone })

    drive.requests = []
    state = await pushToDrive(api, state, { database: phone })
    expect(drive.requests.filter((r) => r.includes('/upload/'))).toEqual(['PATCH /upload/drive/v3/files/f1'])

    await phone.photos.update(id, { blob: photo([9, 9, 9, 9]) })
    drive.requests = []
    await pushToDrive(api, state, { database: phone })
    expect(drive.requests.filter((r) => r.includes('/upload/'))).toHaveLength(2) // data + the retaken photo
    expect([...drive.files.values()].filter((f) => f.appProperties?.bodyhack === 'photo')).toHaveLength(1)
  })

  it("stops with a conflict when Drive has data this phone didn't write, until forced", async () => {
    const drive = new FakeDrive()
    const api = driveClient('test-token', drive.fetch)
    const phoneA = freshDb()
    const phoneB = freshDb()
    await phoneA.dailyLogs.put({ date: '2027-01-04', weightKg: 86 })
    await phoneB.dailyLogs.put({ date: '2027-01-04', weightKg: 90 })

    const stateA = await pushToDrive(api, {}, { database: phoneA })
    // A fresh install with Drive data present, and a phone whose last sync is out of date, both stop.
    await expect(pushToDrive(api, {}, { database: phoneB })).rejects.toBeInstanceOf(DriveConflict)
    await pushToDrive(api, {}, { database: phoneB, force: true })
    await expect(pushToDrive(api, stateA, { database: phoneA })).rejects.toBeInstanceOf(DriveConflict)

    const check = freshDb()
    await restoreFromDrive(api, check)
    expect((await check.dailyLogs.get('2027-01-04'))?.weightKg).toBe(90)
  })
})
