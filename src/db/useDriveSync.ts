import { useEffect, useSyncExternalStore } from 'react'
import { LAST_BACKUP_KEY, TABLES } from './backup.ts'
import { db } from './db.ts'
import { driveClient, DriveError, type DriveFile } from './drive.ts'
import { DriveConflict, pushToDrive, restoreFromDrive, type SyncState } from './driveSync.ts'
import { currentToken, driveConfigured, loadGis, signIn, signOut } from './googleAuth.ts'

/**
 * Drive sync state for the whole app. Connection details live in localStorage (no token: that
 * stays in memory). Every database write marks the data dirty; while signed in, dirty data is
 * pushed after a short pause and when the app goes to the background. After a restart or about
 * an hour, Google needs a tap again, and the status says so instead of popping up by itself.
 */

const STATE_KEY = 'bodyhack.drive'
const DIRTY_KEY = 'bodyhack.drive.dirty'
const AUTO_SYNC_AFTER_MS = 30_000
const ERROR_RETRY_MS = 5 * 60_000

type Stored = SyncState & { connected: boolean }

export type DriveStatus =
  | { kind: 'off' }
  | { kind: 'idle' }
  | { kind: 'syncing' }
  | { kind: 'needs-sign-in' }
  | { kind: 'conflict'; remote: DriveFile }
  | { kind: 'error'; message: string; at: number }

type Snapshot = { stored: Stored; dirty: boolean; status: DriveStatus }

function readStored(): Stored {
  try {
    return { connected: false, ...(JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}') as Partial<Stored>) }
  } catch {
    return { connected: false }
  }
}

let snapshot: Snapshot = {
  stored: readStored(),
  dirty: localStorage.getItem(DIRTY_KEY) === '1',
  status: { kind: readStored().connected ? 'needs-sign-in' : 'off' },
}
const listeners = new Set<() => void>()
/** Bumped on every write, so a push only clears "dirty" if nothing changed meanwhile. */
let changeSeq = 0
let lastChangeAt = 0

function set(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next }
  localStorage.setItem(STATE_KEY, JSON.stringify(snapshot.stored))
  if (snapshot.dirty) localStorage.setItem(DIRTY_KEY, '1')
  else localStorage.removeItem(DIRTY_KEY)
  listeners.forEach((l) => l())
}

function markDirty() {
  changeSeq++
  lastChangeAt = Date.now()
  if (!snapshot.dirty) set({ dirty: true })
}

let watching = false
/** Marks data dirty on any write to any backed-up table. */
function watchForChanges() {
  if (watching) return
  watching = true
  for (const name of TABLES) {
    const table = db.table(name)
    table.hook('creating', markDirty)
    table.hook('updating', markDirty)
    table.hook('deleting', markDirty)
  }
}

async function tokenFor(interactive: boolean): Promise<string | undefined> {
  const t = currentToken()
  if (t || !interactive) return t
  return signIn({ consent: !snapshot.stored.connected })
}

function fail(e: unknown) {
  if (e instanceof DriveConflict) return set({ status: { kind: 'conflict', remote: e.remote } })
  // An expired or revoked token: ask for a tap rather than showing an error.
  if (e instanceof DriveError && e.status === 401) return set({ status: { kind: 'needs-sign-in' } })
  set({ status: { kind: 'error', message: e instanceof Error ? e.message : String(e), at: Date.now() } })
}

let running = false

/** Pushes this phone's data. `interactive`: started by a tap, so it may open Google's popup. */
async function push(opts: { interactive: boolean; force?: boolean }) {
  if (running) return
  running = true
  try {
    const token = await tokenFor(opts.interactive)
    if (!token) return set({ status: { kind: 'needs-sign-in' } })
    set({ status: { kind: 'syncing' }, stored: { ...snapshot.stored, connected: true } })
    const seq = changeSeq
    const state = await pushToDrive(driveClient(token), snapshot.stored, { force: opts.force })
    localStorage.setItem(LAST_BACKUP_KEY, state.lastSyncAt!)
    set({ stored: { ...state, connected: true }, dirty: changeSeq !== seq, status: { kind: 'idle' } })
  } catch (e) {
    fail(e)
  } finally {
    running = false
  }
}

export const driveSync = {
  configured: driveConfigured,
  /** First connection, or reconnecting after a restart: opens Google's popup, then syncs. */
  connect: () => push({ interactive: true }),
  syncNow: () => push({ interactive: true }),
  /** After a conflict: this phone's data replaces Drive's copy. */
  overwriteDrive: () => push({ interactive: true, force: true }),
  /** Replaces this phone's data with Drive's copy. Resolves to the restored row counts. */
  async restore(): Promise<Record<string, number> | undefined> {
    if (running) return undefined
    running = true
    try {
      const token = await tokenFor(true)
      if (!token) return undefined
      set({ status: { kind: 'syncing' } })
      const { state, summary } = await restoreFromDrive(driveClient(token))
      localStorage.setItem(LAST_BACKUP_KEY, state.lastSyncAt!)
      set({ stored: { ...state, connected: true }, dirty: false, status: { kind: 'idle' } })
      return summary
    } catch (e) {
      fail(e)
      return undefined
    } finally {
      running = false
    }
  },
  /** Forgets the connection on this phone. Files already in Drive stay there. */
  disconnect() {
    signOut()
    set({ stored: { connected: false }, status: { kind: 'off' } })
  },
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useDriveSync() {
  return useSyncExternalStore(subscribe, () => snapshot)
}

/** Mounted once in the app shell: watches for changes and pushes them while signed in. */
export function useDriveAutoSync() {
  useEffect(() => {
    if (!driveConfigured) return
    watchForChanges()
    if (snapshot.stored.connected) void loadGis().catch(() => {})
    const auto = () => {
      if (!snapshot.stored.connected || !snapshot.dirty || running) return
      const { status } = snapshot
      // A conflict waits for the user; an error (often no signal at the gym) retries after 5 minutes.
      if (status.kind === 'conflict' || (status.kind === 'error' && Date.now() - status.at < ERROR_RETRY_MS)) return
      if (!currentToken()) {
        if (snapshot.status.kind !== 'needs-sign-in') set({ status: { kind: 'needs-sign-in' } })
        return
      }
      void push({ interactive: false })
    }
    const timer = setInterval(() => {
      if (Date.now() - lastChangeAt >= AUTO_SYNC_AFTER_MS) auto()
    }, 10_000)
    const onHide = () => document.visibilityState === 'hidden' && auto()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])
}
