import { BehaviorSubject } from 'rxjs'
import { describe, expect, it, vi } from 'vitest'
import type { DXCUserInteraction, UserLogin } from 'dexie-cloud-addon'
import { answerCloudDialogs, cloudOptions, fetchTokens, signIn, SignInError, TOKEN_ENDPOINT } from './cloud.ts'
import type { BodyHackDB } from './db.ts'

const PARAMS = { public_key: '-----BEGIN PUBLIC KEY-----' }

/** A stand-in for db.cloud: login() calls fetchTokens the way Dexie does, and stores the user. */
function fakeDb(fetchFn: typeof fetch) {
  const currentUser = new BehaviorSubject<UserLogin>({ claims: {}, lastLogin: new Date(0), isLoggedIn: false })
  const userInteraction = new BehaviorSubject<DXCUserInteraction | undefined>(undefined)
  const login = vi.fn(async () => {
    try {
      const tokens = await fetchTokens(PARAMS, fetchFn)
      currentUser.next({ ...currentUser.value, userId: tokens.claims.sub, isLoggedIn: true })
    } catch {
      // Dexie swaps the error for a generic one.
      throw new Error("We're having a problem authenticating right now.")
    }
  })
  return { cloud: { currentUser, userInteraction, login } } as unknown as BodyHackDB
}

const ok = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ type: 'tokens', claims: { sub: 'bodyhack-owner' } })))

describe('cloud options', () => {
  it('keeps the existing database: no name suffix, no forced login, our own token exchange', () => {
    const options = cloudOptions('https://zabc.dexie.cloud')
    expect(options).toMatchObject({ databaseUrl: 'https://zabc.dexie.cloud', nameSuffix: false, requireAuth: false, customLoginGui: true })
    expect(options.fetchTokens).toBeTypeOf('function')
  })
})

describe('cloud sign-in', () => {
  it('sends the typed credentials with Dexie’s public key, and forgets them afterwards', async () => {
    const database = fakeDb(ok)
    await signIn(database, ' mrinmoy ', 'secret password')
    const [url, init] = ok.mock.calls[0]
    expect(url).toBe(TOKEN_ENDPOINT)
    expect(JSON.parse(String(init!.body))).toEqual({ username: 'mrinmoy', password: 'secret password', public_key: PARAMS.public_key })
    expect(database.cloud.currentUser.value).toMatchObject({ isLoggedIn: true, userId: 'bodyhack-owner' })

    // A later token request from Dexie (e.g. after the refresh token expired) has no password to send.
    await expect(fetchTokens(PARAMS, ok)).rejects.toThrow('Signed out')
  })

  it('shows our own message, not Dexie’s generic one', async () => {
    const denied = vi.fn<typeof fetch>(async () => new Response('{}', { status: 401 }))
    await expect(signIn(fakeDb(denied), 'mrinmoy', 'nope')).rejects.toThrow(new SignInError('Wrong username or password.'))
    const down = vi.fn<typeof fetch>(async () => new Response('{}', { status: 502 }))
    await expect(signIn(fakeDb(down), 'mrinmoy', 'x')).rejects.toThrow('Sign-in failed on the server (502)')
    const offline = vi.fn<typeof fetch>(async () => Promise.reject(new TypeError('Failed to fetch')))
    await expect(signIn(fakeDb(offline), 'mrinmoy', 'x')).rejects.toThrow("Can't reach the server")
  })

  it('answers Dexie’s dialogs so a login never hangs', () => {
    const database = fakeDb(ok)
    const sub = answerCloudDialogs(database)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const alert = { type: 'message-alert', title: 'Error', alerts: [{ type: 'error', messageCode: 'X', message: 'boom', messageParams: {} }], onSubmit: vi.fn(), onCancel: vi.fn() }
    const prompt = { type: 'email', title: 'Email', alerts: [], onSubmit: vi.fn(), onCancel: vi.fn() }
    database.cloud.userInteraction.next(alert as unknown as DXCUserInteraction)
    database.cloud.userInteraction.next(prompt as unknown as DXCUserInteraction)
    expect(alert.onSubmit).toHaveBeenCalled()
    expect(prompt.onCancel).toHaveBeenCalled()
    sub.unsubscribe()
    warn.mockRestore()
  })
})
