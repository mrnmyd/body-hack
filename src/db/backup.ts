import { db, type BodyHackDB, type ProgressPhoto } from './db.ts'

/**
 * The backup file is the safety net beside cloud sync: plain JSON with every table; photos travel as
 * data URLs so one file restores everything. Sync metadata (realmId, owner, $ts) is left out, so a
 * file restores into any account.
 */

export const TABLES = ['dailyLogs', 'workouts', 'meals', 'measurements', 'progressPhotos', 'deloads'] as const
export type TableName = (typeof TABLES)[number]

type StoredPhoto = Omit<ProgressPhoto, 'blob'> & { image: string }

export type BackupFile = {
  app: 'bodyhack'
  /** The Dexie schema version the rows were written with. */
  schemaVersion: number
  exportedAt: string
  tables: Record<TableName, unknown[]>
}

export const LAST_BACKUP_KEY = 'bodyhack.lastBackup'

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`
}

function dataUrlToBlob(url: string): Blob {
  const match = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(url)
  if (!match || !match[2]) throw new Error('A photo in the backup is not a base64 data URL')
  const binary = atob(match[3])
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: match[1] })
}

const SYNC_FIELDS = ['realmId', 'owner', '$ts']

function withoutSyncFields(row: object): object {
  return Object.fromEntries(Object.entries(row).filter(([k]) => !SYNC_FIELDS.includes(k)))
}

export async function exportBackup(database: BodyHackDB = db, now = new Date()): Promise<BackupFile> {
  const tables = {} as Record<TableName, unknown[]>
  await database.transaction('r', TABLES.map((t) => database.table(t)), async () => {
    for (const t of TABLES) tables[t] = (await database.table(t).toArray()).map(withoutSyncFields)
  })
  tables.progressPhotos = await Promise.all(
    (tables.progressPhotos as ProgressPhoto[]).map(async ({ blob, ...rest }): Promise<StoredPhoto> => ({ ...rest, image: await blobToDataUrl(blob) })),
  )
  return { app: 'bodyhack', schemaVersion: database.verno, exportedAt: now.toISOString(), tables }
}

export class BackupError extends Error {}

/** Checks a file's shape before anything is replaced. */
export function parseBackup(text: string, database: BodyHackDB = db): BackupFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new BackupError('This file is not valid JSON.')
  }
  const file = data as Partial<BackupFile>
  if (!file || typeof file !== 'object' || file.app !== 'bodyhack' || typeof file.tables !== 'object' || !file.tables) {
    throw new BackupError('This is not a BodyHack backup file.')
  }
  if (typeof file.schemaVersion !== 'number' || file.schemaVersion > database.verno) {
    throw new BackupError('This backup comes from a newer version of the app. Update the app first.')
  }
  const source = file.schemaVersion < 3 ? fromV2Tables(file.tables as Record<string, unknown>) : (file.tables as Record<string, unknown>)
  const tables = {} as Record<TableName, unknown[]>
  for (const t of TABLES) {
    const rows = source[t] ?? []
    if (!Array.isArray(rows)) throw new BackupError(`The ${t} table in this file is damaged.`)
    tables[t] = rows
  }
  return { app: 'bodyhack', schemaVersion: file.schemaVersion, exportedAt: String(file.exportedAt ?? ''), tables }
}

/** Files from before cloud sync (schema v1–v2) used auto-increment ids and other table names. */
function fromV2Tables(old: Record<string, unknown>): Record<string, unknown> {
  const withoutIds = (rows: unknown) =>
    Array.isArray(rows) ? rows.map((r) => Object.fromEntries(Object.entries(r as object).filter(([k]) => k !== 'id'))) : rows
  return {
    dailyLogs: old.dailyLogs,
    workouts: withoutIds(old.workoutLogs),
    meals: withoutIds(old.mealLogs),
    measurements: old.measurements,
    progressPhotos: withoutIds(old.photos),
    deloads: old.deloads,
  }
}

export function backupCounts(file: BackupFile): Record<TableName, number> {
  return Object.fromEntries(TABLES.map((t) => [t, file.tables[t].length])) as Record<TableName, number>
}

/** Replaces everything on this device with the backup, all or nothing. */
export async function restoreBackup(file: BackupFile, database: BodyHackDB = db): Promise<void> {
  const photos = (file.tables.progressPhotos as StoredPhoto[]).map(({ image, ...rest }) => ({ ...rest, blob: dataUrlToBlob(image) }))
  await database.transaction('rw', TABLES.map((t) => database.table(t)), async () => {
    for (const t of TABLES) {
      await database.table(t).clear()
      await database.table(t).bulkPut(t === 'progressPhotos' ? photos : file.tables[t])
    }
  })
}

export function backupFileName(date: string): string {
  return `bodyhack-backup-${date}.json`
}
