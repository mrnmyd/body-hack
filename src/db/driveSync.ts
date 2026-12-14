import { backupCounts, blobToDataUrl, exportBackup, parseBackup, restoreBackup, type BackupFile } from './backup.ts'
import { db, type BodyHackDB, type ProgressPhoto } from './db.ts'
import type { DriveClient, DriveFile } from './drive.ts'

/**
 * Drive sync = an off-phone copy kept up to date: this phone pushes its data, and a new phone
 * (or a cleared browser) restores from it. It is not a two-way merge. If Drive holds data this
 * phone didn't write (another device, an older install), pushing stops with a conflict and the
 * user chooses which copy wins.
 */

const DATA_NAME = 'bodyhack-data.json'

/** What this phone remembers about its last sync (in localStorage). */
export type SyncState = {
  dataFileId?: string
  /** modifiedTime of the data file as this phone last wrote or restored it. */
  remoteModified?: string
  lastSyncAt?: string
}

export class DriveConflict extends Error {
  readonly remote: DriveFile
  constructor(remote: DriveFile) {
    super('Google Drive has data this phone did not write.')
    this.remote = remote
  }
}

const photoKey = (p: { date: string; pose: string }) => `${p.date}|${p.pose}`

/** The newest data file in Drive, if any. */
export async function remoteData(api: DriveClient): Promise<DriveFile | undefined> {
  return (await api.list('data'))[0]
}

/**
 * Uploads this phone's data, then any photo Drive doesn't have (or has at a different size).
 * Without `force`, refuses to overwrite a data file this phone didn't write last.
 */
export async function pushToDrive(
  api: DriveClient,
  state: SyncState,
  opts: { force?: boolean; database?: BodyHackDB; now?: Date } = {},
): Promise<SyncState> {
  const database = opts.database ?? db
  const now = opts.now ?? new Date()
  const remote = await remoteData(api)
  if (remote && !opts.force && (remote.id !== state.dataFileId || remote.modifiedTime !== state.remoteModified)) {
    throw new DriveConflict(remote)
  }

  const folder = await api.folder()
  const data = JSON.stringify(await exportBackup(database, now, { photos: false }))
  const written = remote
    ? await api.update(remote.id, data, 'application/json')
    : await api.create({ name: DATA_NAME, parents: [folder], appProperties: { bodyhack: 'data' } }, data, 'application/json')

  const remotePhotos = new Map((await api.list('photo')).map((f) => [photoKey({ date: f.appProperties!.date, pose: f.appProperties!.pose }), f]))
  for (const p of await database.photos.toArray()) {
    const existing = remotePhotos.get(photoKey(p))
    if (existing && Number(existing.size) === p.blob.size) continue
    const type = p.blob.type || 'image/jpeg'
    if (existing) await api.update(existing.id, p.blob, type)
    else
      await api.create(
        { name: `bodyhack-${p.date}-${p.pose}.jpg`, parents: [folder], appProperties: { bodyhack: 'photo', date: p.date, pose: p.pose } },
        p.blob,
        type,
      )
  }
  return { dataFileId: written.id, remoteModified: written.modifiedTime, lastSyncAt: now.toISOString() }
}

/** Reads Drive's copy (data file + photos) as a backup file, checked, without touching the phone. */
export async function fetchFromDrive(api: DriveClient, database: BodyHackDB = db): Promise<{ file: BackupFile; remote: DriveFile }> {
  const remote = await remoteData(api)
  if (!remote) throw new Error('There is no BodyHack data in Google Drive yet.')
  const file = parseBackup(await (await api.download(remote.id)).text(), database)
  const photos = await api.list('photo')
  file.tables.photos = await Promise.all(
    photos.map(async (f) => ({ date: f.appProperties!.date, pose: f.appProperties!.pose as ProgressPhoto['pose'], image: await blobToDataUrl(await api.download(f.id)) })),
  )
  return { file, remote }
}

/** Replaces this phone's data with Drive's copy. */
export async function restoreFromDrive(api: DriveClient, database: BodyHackDB = db, now = new Date()): Promise<{ state: SyncState; summary: Record<string, number> }> {
  const { file, remote } = await fetchFromDrive(api, database)
  await restoreBackup(file, database)
  return { state: { dataFileId: remote.id, remoteModified: remote.modifiedTime, lastSyncAt: now.toISOString() }, summary: backupCounts(file) }
}
