import { useState, type FormEvent } from 'react'
import { signIn, signOut } from '../../db/cloud.ts'
import { db } from '../../db/db.ts'
import { syncLabel, useCloudSync } from '../../db/useCloudSync.ts'

const TONE = { ok: 'text-lime', busy: 'text-muted', warn: 'text-amber' } as const

/** Sign in to cloud sync with the owner's username and password. There is no sign-up. */
export function CloudSection() {
  const { configured, user, syncState } = useCloudSync()
  const [reauth, setReauth] = useState(false)
  const [confirmOut, setConfirmOut] = useState(false)
  const [busy, setBusy] = useState(false)

  if (!configured) {
    return (
      <section className="rounded-3xl border border-line bg-surface p-4 text-[13px] text-ink-soft">
        <b className="text-ink">Cloud sync is off.</b> This build has no database URL; the README explains the one-time setup (“Cloud sync”).
      </section>
    )
  }

  if (!user?.isLoggedIn || reauth) {
    return <SignInForm onDone={() => setReauth(false)} />
  }

  const status = syncLabel(syncState)

  async function out() {
    if (!confirmOut) return setConfirmOut(true)
    setBusy(true)
    try {
      await signOut(db)
    } finally {
      setBusy(false)
      setConfirmOut(false)
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold">Cloud sync</span>
        <span className="text-xs font-semibold text-lime">Signed in</span>
      </div>
      <div className="flex flex-col gap-1 text-[13px]">
        <span className="text-ink-soft">
          Signed in as <b className="text-ink">{user.name ?? user.userId}</b>. Every change syncs on its own, and this phone keeps working offline.
        </span>
        <span role="status" className={`text-xs ${TONE[status.tone]}`}>
          {status.text}
        </span>
      </div>
      {syncState?.phase === 'error' && (
        <button type="button" onClick={() => setReauth(true)} className="min-h-12 rounded-2xl bg-lime font-bold text-ground">
          Sign in again
        </button>
      )}
      <button type="button" disabled={busy} onClick={() => void out()} className="self-start text-xs text-muted underline disabled:opacity-40">
        {confirmOut
          ? syncState?.phase === 'in-sync'
            ? 'Tap again: sign out and remove the data from this phone (it stays in the cloud)'
            : 'Tap again: changes not yet synced will be lost'
          : 'Sign out'}
      </button>
    </section>
  )
}

function SignInForm({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(db, username, password)
      setPassword('')
      onDone()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'min-h-12 rounded-2xl border border-line-strong bg-surface-2 px-4 text-base text-ink placeholder:text-muted'

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4">
      <div className="flex flex-col gap-1">
        <span className="font-semibold">Cloud sync</span>
        <span className="text-[13px] text-ink-soft">
          Sign in to keep this phone in sync with the cloud. Your data on this phone is uploaded the first time.
        </span>
      </div>
      <input
        aria-label="Username"
        placeholder="Username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        className={input}
      />
      <input
        aria-label="Password"
        placeholder="Password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className={input}
      />
      {error && (
        <p role="alert" className="text-[13px] text-coral">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="min-h-12 rounded-2xl bg-lime font-bold text-ground disabled:opacity-40">
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}
