import { useState } from 'react'
import { driveSync, useDriveSync } from '../../db/useDriveSync.ts'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

type Confirm = 'restore' | 'overwrite' | null

/** Connect, sync, restore and resolve conflicts with the copy in Google Drive. */
export function DriveSection() {
  const { stored, dirty, status } = useDriveSync()
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [restored, setRestored] = useState<string | null>(null)
  const busy = status.kind === 'syncing'

  const twice = (kind: Exclude<Confirm, null>, run: () => Promise<unknown>) => () => {
    if (confirm !== kind) return setConfirm(kind)
    setConfirm(null)
    void run()
  }
  const restore = async () => {
    setRestored(null)
    const summary = await driveSync.restore()
    if (summary) setRestored(`Restored from Drive: ${summary.dailyLogs} days, ${summary.workoutLogs} sessions, ${summary.mealLogs} meals, ${summary.measurements} check-ins, ${summary.photos} photos.`)
  }

  if (!driveSync.configured) {
    return (
      <section className="rounded-3xl border border-line bg-surface p-4 text-[13px] text-muted">
        <span className="font-semibold text-ink-soft">Google Drive sync is off.</span> This build has no Google client ID; the README explains the one-time
        setup (“Google Drive sync”).
      </section>
    )
  }

  const card = 'flex flex-col gap-3 rounded-3xl border bg-surface p-4'
  if (!stored.connected && status.kind !== 'conflict' && status.kind !== 'syncing') {
    return (
      <section className={`${card} border-line`} aria-label="Google Drive">
        <div className="flex flex-col gap-1">
          <span className="font-semibold">Google Drive</span>
          <span className="text-[13px] text-ink-soft">
            Keeps a copy in a BodyHack folder in your Drive and updates it while you use the app. The app can only see the files it creates there.
          </span>
        </div>
        <button type="button" onClick={() => void driveSync.connect()} className="min-h-12 rounded-2xl bg-lime font-bold text-ground">
          Connect Google Drive
        </button>
        {status.kind === 'error' && <p role="status" className="text-sm text-coral">{status.message}</p>}
      </section>
    )
  }

  const line =
    status.kind === 'syncing'
      ? 'Syncing…'
      : status.kind === 'error'
        ? status.message
        : status.kind === 'needs-sign-in'
          ? dirty
            ? 'Changes waiting. After a restart Google needs a tap: Sync now.'
            : `Up to date${stored.lastSyncAt ? ` as of ${when(stored.lastSyncAt)}` : ''}. After a restart, the next sync needs a tap.`
          : dirty
            ? 'Changes waiting; they sync within a minute.'
            : `Synced ${stored.lastSyncAt ? when(stored.lastSyncAt) : ''}`

  return (
    <section className={`${card} ${status.kind === 'conflict' ? 'border-amber-line' : 'border-cyan-line'}`} aria-label="Google Drive">
      <div className="flex flex-col gap-1">
        <span className="flex items-center justify-between font-semibold">
          Google Drive
          <span className="text-xs font-semibold text-cyan">Connected</span>
        </span>
        {status.kind !== 'conflict' && (
          <span role="status" className={`text-[13px] ${status.kind === 'error' ? 'text-coral' : dirty ? 'text-amber' : 'text-ink-soft'}`}>
            {line}
          </span>
        )}
      </div>

      {status.kind === 'conflict' ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-amber-line bg-amber-deep p-3.5 text-[13px]">
          <span>
            Drive already has BodyHack data, saved <b>{when(status.remote.modifiedTime)}</b>, that this phone didn't write: another phone or an earlier
            install. Pick which copy to keep.
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={twice('restore', restore)}
            className="min-h-11 rounded-xl bg-amber font-bold text-ground disabled:opacity-40"
          >
            {confirm === 'restore' ? 'Tap again: replace this phone’s data' : 'Use Drive’s copy on this phone'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={twice('overwrite', () => driveSync.overwriteDrive())}
            className="min-h-11 rounded-xl border border-amber-line font-semibold text-amber disabled:opacity-40"
          >
            {confirm === 'overwrite' ? 'Tap again: replace Drive’s copy' : 'Keep this phone’s data in Drive'}
          </button>
        </div>
      ) : (
        <>
          <button type="button" disabled={busy} onClick={() => void driveSync.syncNow()} className="min-h-12 rounded-2xl bg-lime font-bold text-ground disabled:opacity-40">
            Sync now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={twice('restore', restore)}
            className="text-[13px] font-semibold text-cyan disabled:opacity-40"
          >
            {confirm === 'restore' ? 'Tap again: replace this phone’s data with Drive’s' : 'Restore this phone from Drive'}
          </button>
        </>
      )}
      {restored && <p className="text-sm text-lime">{restored}</p>}
      <button type="button" onClick={() => driveSync.disconnect()} className="self-start text-xs text-muted underline">
        Disconnect (files stay in Drive)
      </button>
    </section>
  )
}
