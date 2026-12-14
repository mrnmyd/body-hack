import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ScreenHeader } from '../components/ScreenHeader.tsx'
import {
  backupCounts,
  BackupError,
  backupFileName,
  exportBackup,
  LAST_BACKUP_KEY,
  parseBackup,
  restoreBackup,
  type BackupFile,
  type TableName,
} from '../db/backup.ts'
import { shortDate, toISODate } from '../lib/dates.ts'
import { useToday } from '../lib/useToday.ts'

const TABLE_LABELS: Record<TableName, string> = {
  dailyLogs: 'days',
  workoutLogs: 'sessions',
  mealLogs: 'meals',
  measurements: 'check-ins',
  photos: 'photos',
  gameEvents: 'events',
  deloads: 'early deloads',
}

function summary(file: BackupFile) {
  const counts = backupCounts(file)
  return (Object.keys(TABLE_LABELS) as TableName[])
    .filter((t) => t !== 'gameEvents' && t !== 'deloads')
    .map((t) => `${counts[t]} ${TABLE_LABELS[t]}`)
    .join(' · ')
}

export function BackupScreen() {
  const { today } = useToday()
  const { search } = useLocation()
  const [lastBackup, setLastBackup] = useState(() => localStorage.getItem(LAST_BACKUP_KEY))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [pending, setPending] = useState<BackupFile | null>(null)
  const [confirming, setConfirming] = useState(false)

  function markBackedUp() {
    const at = new Date().toISOString()
    localStorage.setItem(LAST_BACKUP_KEY, at)
    setLastBackup(at)
  }

  async function makeFile() {
    const data = await exportBackup()
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    return { data, file: new File([blob], backupFileName(today), { type: 'application/json' }) }
  }

  async function share() {
    setBusy(true)
    setMessage(null)
    try {
      const { data, file } = await makeFile()
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'BodyHack backup' })
      } else {
        download(file)
      }
      markBackedUp()
      setMessage({ tone: 'ok', text: `Backup ready: ${summary(data)}.` })
    } catch (e) {
      // Closing the share sheet is not an error, but nothing was saved either.
      if ((e as Error).name !== 'AbortError') setMessage({ tone: 'error', text: `Backup failed: ${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  async function downloadOnly() {
    setBusy(true)
    setMessage(null)
    try {
      const { data, file } = await makeFile()
      download(file)
      markBackedUp()
      setMessage({ tone: 'ok', text: `Downloaded ${file.name}: ${summary(data)}.` })
    } catch (e) {
      setMessage({ tone: 'error', text: `Backup failed: ${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  async function pick(file: File | undefined) {
    setMessage(null)
    setPending(null)
    setConfirming(false)
    if (!file) return
    try {
      setPending(parseBackup(await file.text()))
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof BackupError ? e.message : `Could not read the file: ${(e as Error).message}` })
    }
  }

  async function restore() {
    if (!pending) return
    if (!confirming) return setConfirming(true)
    setBusy(true)
    try {
      await restoreBackup(pending)
      setMessage({ tone: 'ok', text: `Restored ${summary(pending)}.` })
      setPending(null)
      setConfirming(false)
    } catch (e) {
      setMessage({ tone: 'error', text: `Restore failed, nothing was changed: ${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  const lastDate = lastBackup ? toISODate(new Date(lastBackup)) : undefined

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader
        eyebrow="Everything lives on this phone"
        title="Backup"
        aside={
          <Link to={`/journey${search}`} className="pb-1 text-sm font-semibold text-cyan">
            Back
          </Link>
        }
      />

      <section className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4">
        <div className="flex flex-col gap-1">
          <span className="font-semibold">Save a backup</span>
          <span className="text-[13px] text-ink-soft">
            One file with every log, check-in and photo. Save it to Google Drive or Files from the share sheet, ideally every Sunday after the
            check-in.
          </span>
          <span className={`text-xs ${lastDate ? 'text-muted' : 'text-amber'}`}>
            {lastDate ? `Last backup ${shortDate(lastDate, true)}` : 'No backup yet. Clearing the browser or losing the phone loses everything.'}
          </span>
        </div>
        <button type="button" disabled={busy} onClick={() => void share()} className="min-h-12 rounded-2xl bg-lime font-bold text-ground disabled:opacity-40">
          Back up now
        </button>
        <button type="button" disabled={busy} onClick={() => void downloadOnly()} className="text-[13px] font-semibold text-cyan disabled:opacity-40">
          Download the file instead
        </button>
      </section>

      <section className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4">
        <div className="flex flex-col gap-1">
          <span className="font-semibold">Restore from a file</span>
          <span className="text-[13px] text-ink-soft">For a new phone or a cleared browser. Restoring replaces everything on this phone.</span>
        </div>
        <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-line-strong bg-surface-2 font-semibold">
          Choose backup file
          <input type="file" accept="application/json,.json" aria-label="Choose backup file" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
        {pending && (
          <div className="flex flex-col gap-2 rounded-2xl border border-amber-line bg-amber-deep p-3.5 text-[13px]">
            <span>
              Backup from <b>{pending.exportedAt ? shortDate(toISODate(new Date(pending.exportedAt)), true) : 'an unknown date'}</b>: {summary(pending)}.
            </span>
            <button type="button" disabled={busy} onClick={() => void restore()} className="min-h-11 rounded-xl bg-amber font-bold text-ground disabled:opacity-40">
              {confirming ? 'Tap again: replace everything' : 'Replace this phone’s data'}
            </button>
          </div>
        )}
      </section>

      {message && (
        <p role="status" className={`text-sm ${message.tone === 'ok' ? 'text-lime' : 'text-coral'}`}>
          {message.text}
        </p>
      )}

      <p className="text-xs leading-relaxed text-muted">
        Automatic Google Drive sync comes later: it needs a Google Cloud sign-in client set up first. Until then the share sheet can save straight to
        Drive.
      </p>
    </div>
  )
}

function download(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
