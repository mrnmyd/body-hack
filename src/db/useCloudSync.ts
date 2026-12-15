import { useObservable } from 'dexie-react-hooks'
import type { SyncState, UserLogin } from 'dexie-cloud-addon'
import { CLOUD_URL } from './cloud.ts'
import { db } from './db.ts'

export type CloudSync = {
  /** False when the build has no database URL: the app is local-only. */
  configured: boolean
  user: UserLogin | undefined
  syncState: SyncState | undefined
}

export function useCloudSync(): CloudSync {
  const user = useObservable(db.cloud.currentUser)
  const syncState = useObservable(db.cloud.syncState)
  return { configured: !!CLOUD_URL, user, syncState }
}

/** A short status line for a signed-in user. */
export function syncLabel(state: SyncState | undefined): { tone: 'ok' | 'busy' | 'warn'; text: string } {
  switch (state?.phase) {
    case 'in-sync':
      return { tone: 'ok', text: 'Up to date' }
    case 'pushing':
    case 'pulling':
      return { tone: 'busy', text: 'Syncing…' }
    case 'offline':
      return { tone: 'warn', text: "Offline: changes sync when you're back online" }
    case 'error':
      return { tone: 'warn', text: `Sync stopped: ${state.error?.message ?? 'unknown error'}` }
    default:
      return { tone: 'busy', text: 'Waiting to sync' }
  }
}
