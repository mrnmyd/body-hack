import type { DexieCloudOptions } from 'dexie-cloud-addon'
import type { BodyHackDB } from './db.ts'

/**
 * Cloud sync through Dexie Cloud, signed in with a username and password that only the owner knows.
 * There is no sign-up: the password is checked by our Vercel function (api/dexie-token.ts), which
 * alone holds the Dexie Cloud client secret and only ever issues tokens for the one owner account.
 * Dexie keeps the session (a refresh token) for months; the password is never stored on the phone.
 */

export const CLOUD_URL = import.meta.env.VITE_DEXIE_CLOUD_URL ?? ''
export const TOKEN_ENDPOINT = '/api/dexie-token'

type Credentials = { username: string; password: string }
type TokenParams = Parameters<NonNullable<DexieCloudOptions['fetchTokens']>>[0]

export class SignInError extends Error {}

/** Set only while a sign-in is running, then forgotten. */
let pending: Credentials | null = null
/** Dexie replaces fetchTokens errors with a generic message; this keeps ours for the form. */
let lastError: Error | null = null

/** Exchanges the typed credentials for Dexie Cloud tokens through our function. */
export async function fetchTokens({ public_key }: TokenParams, fetchFn: typeof fetch = fetch) {
  lastError = null
  try {
    if (!pending) throw new SignInError('Signed out. Sign in again on the Backup screen.')
    let res: Response
    try {
      res = await fetchFn(TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...pending, public_key }),
      })
    } catch {
      throw new SignInError("Can't reach the server. Check the connection and try again.")
    }
    if (res.status === 401) throw new SignInError('Wrong username or password.')
    if (res.status === 429) throw new SignInError('Too many attempts. Wait a minute and try again.')
    if (!res.ok) throw new SignInError(`Sign-in failed on the server (${res.status}). Try again later.`)
    return await res.json()
  } catch (e) {
    lastError = e as Error
    throw e
  }
}

export function cloudOptions(databaseUrl: string): DexieCloudOptions {
  return {
    databaseUrl,
    // Keep the database named 'bodyhack'. The default (true) renames it to 'bodyhack-<db id>', which would
    // leave every log already on the phone behind in the old database, unseen and never uploaded.
    nameSuffix: false,
    // The app works offline and signed out; sign-in only adds sync. Never block the gym flow on a login.
    requireAuth: false,
    // Dexie's own dialogs are for its email-code login, which this app doesn't use.
    customLoginGui: true,
    socialAuth: false,
    fetchTokens: (params) => fetchTokens(params),
  }
}

/**
 * With customLoginGui, Dexie waits on db.cloud.userInteraction for any dialog it raises. Answer them
 * so nothing hangs: alerts are dismissed (the form shows our own message), anything else is cancelled.
 */
export function answerCloudDialogs(database: BodyHackDB) {
  return database.cloud.userInteraction.subscribe((ui) => {
    if (!ui) return
    if (ui.type === 'message-alert') {
      console.warn('Dexie Cloud:', ui.title, ui.alerts.map((a) => a.message).join(' '))
      ui.onSubmit({})
    } else {
      ui.onCancel()
    }
  })
}

export async function signIn(database: BodyHackDB, username: string, password: string): Promise<void> {
  pending = { username: username.trim(), password }
  lastError = null
  try {
    await database.cloud.login()
  } catch (e) {
    throw lastError ?? (navigator.onLine ? e : new SignInError("You're offline. Sign in when you have a connection."))
  } finally {
    pending = null
  }
  if (!database.cloud.currentUser.value.isLoggedIn) throw lastError ?? new SignInError('Sign-in failed. Try again.')
}

/** Logging out wipes this phone's copy (it stays in the cloud); `force` also drops changes not yet synced. */
export function signOut(database: BodyHackDB): Promise<void> {
  return database.cloud.logout({ force: true })
}
