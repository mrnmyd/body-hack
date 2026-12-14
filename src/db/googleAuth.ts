/**
 * Google sign-in for Drive sync with Google Identity Services' token model: no server, a
 * short-lived access token (about an hour) kept in memory only, never stored.
 * Asking for a token opens Google's popup, so it must start from a tap.
 */

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
export const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''
export const driveConfigured = CLIENT_ID.trim() !== ''

type TokenResponse = { access_token: string; expires_in: number; error?: string; error_description?: string }
type Gis = {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string
        scope: string
        callback: (r: TokenResponse) => void
        error_callback?: (e: { type: string; message?: string }) => void
      }): { requestAccessToken(o?: { prompt?: string }): void }
      hasGrantedAllScopes(r: TokenResponse, ...scopes: string[]): boolean
      revoke(token: string, done?: () => void): void
    }
  }
}

declare global {
  interface Window {
    google?: Gis
  }
}

let token: { value: string; expiresAt: number } | undefined
let loading: Promise<void> | undefined

/** A token that is still good for at least a minute, if there is one. */
export function currentToken(): string | undefined {
  return token && token.expiresAt - 60_000 > Date.now() ? token.value : undefined
}

/** Loads Google's script ahead of time, so a later tap can open the popup straight away. */
export function loadGis(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading = undefined
      reject(new Error('Could not reach Google. Check the connection and try again.'))
    }
    document.head.append(s)
  })
  return loading
}

/** Opens Google's popup. `consent` forces the consent screen (first connection). */
export async function signIn(opts: { consent: boolean }): Promise<string> {
  // Await only when the script isn't there yet: otherwise the popup opens in the same tap.
  if (!window.google?.accounts) await loadGis()
  const oauth2 = window.google!.accounts.oauth2
  return new Promise((resolve, reject) => {
    oauth2
      .initTokenClient({
        client_id: CLIENT_ID,
        scope: DRIVE_SCOPE,
        callback: (r) => {
          if (r.error) return reject(new Error(r.error_description ?? r.error))
          if (!oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) return reject(new Error('Drive access was not granted. Tick the Drive box to sync.'))
          token = { value: r.access_token, expiresAt: Date.now() + r.expires_in * 1000 }
          resolve(r.access_token)
        },
        error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Sign-in was closed before it finished.' : (e.message ?? 'Sign-in failed.'))),
      })
      .requestAccessToken({ prompt: opts.consent ? 'consent' : '' })
  })
}

export function signOut(): void {
  if (token && window.google?.accounts) window.google.accounts.oauth2.revoke(token.value)
  token = undefined
}
