// @vitest-environment node
/// <reference types="node" />
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { handleTokenRequest, OWNER_ID, resetRateLimit, verifyPassword, type TokenEnv } from '../../api/dexie-token.ts'
import { hashPassword } from '../../scripts/hash-password.mjs'

const PASSWORD = 'correct horse battery staple'
const PUBLIC_KEY = '-----BEGIN PUBLIC KEY-----\nabc\n-----END PUBLIC KEY-----'
let env: TokenEnv

beforeAll(async () => {
  env = {
    BODYHACK_USERNAME: 'Mrinmoy',
    BODYHACK_PASSWORD_HASH: await hashPassword(PASSWORD),
    VITE_DEXIE_CLOUD_URL: 'https://zabc.dexie.cloud/',
    DEXIE_CLOUD_CLIENT_ID: 'client-id',
    DEXIE_CLOUD_CLIENT_SECRET: 'client-secret',
  }
})
afterEach(() => resetRateLimit())

const tokens = { type: 'tokens', accessToken: 'at', accessTokenExpiration: 1, refreshToken: 'rt', claims: { sub: OWNER_ID }, userType: 'prod' }

function post(body: unknown, ip = '1.2.3.4') {
  return new Request('https://body-hack.vercel.app/api/dexie-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify(body),
  })
}

function dexieOk() {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(tokens), { status: 200 }))
}

describe('password hash', () => {
  it('verifies the hash the script prints, and nothing else', async () => {
    const stored = await hashPassword(PASSWORD)
    expect(stored).toMatch(/^scrypt\$16384\$8\$1\$/)
    expect(await verifyPassword(PASSWORD, stored)).toBe(true)
    expect(await verifyPassword(`${PASSWORD} `, stored)).toBe(false)
    expect(await verifyPassword(PASSWORD, 'not-a-hash')).toBe(false)
  })
})

describe('POST /api/dexie-token', () => {
  it('signs the owner in: asks Dexie Cloud for tokens for the fixed owner id, secret server-side only', async () => {
    const fetchFn = dexieOk()
    const res = await handleTokenRequest(post({ username: ' mrinmoy ', password: PASSWORD, public_key: PUBLIC_KEY }), env, fetchFn)
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual(tokens)

    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('https://zabc.dexie.cloud/token')
    expect(JSON.parse(String(init!.body))).toEqual({
      grant_type: 'client_credentials',
      scopes: ['ACCESS_DB'],
      public_key: PUBLIC_KEY,
      client_id: 'client-id',
      client_secret: 'client-secret',
      claims: { sub: OWNER_ID, name: 'Mrinmoy' },
    })
  })

  it('refuses a wrong password or username without contacting Dexie Cloud', async () => {
    const fetchFn = dexieOk()
    for (const body of [
      { username: 'mrinmoy', password: 'wrong password!!', public_key: PUBLIC_KEY },
      { username: 'someone', password: PASSWORD, public_key: PUBLIC_KEY },
    ]) {
      const res = await handleTokenRequest(post(body), env, fetchFn)
      expect(res.status).toBe(401)
      expect(await res.json()).toEqual({ error: 'Wrong username or password.' })
    }
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('rejects malformed requests', async () => {
    const bad = new Request('https://x/api/dexie-token', { method: 'POST', body: 'nope' })
    expect((await handleTokenRequest(bad, env, dexieOk())).status).toBe(400)
    expect((await handleTokenRequest(post({ username: 'mrinmoy', password: PASSWORD }), env, dexieOk())).status).toBe(400)
  })

  it('slows down guessing: 10 failures from one address in 15 minutes, then 429', async () => {
    const wrong = { username: 'mrinmoy', password: 'guess guess guess', public_key: PUBLIC_KEY }
    const t0 = 1_000_000
    for (let i = 0; i < 10; i++) expect((await handleTokenRequest(post(wrong), env, dexieOk(), t0)).status).toBe(401)
    const right = { username: 'mrinmoy', password: PASSWORD, public_key: PUBLIC_KEY }
    expect((await handleTokenRequest(post(right), env, dexieOk(), t0 + 1000)).status).toBe(429)
    expect((await handleTokenRequest(post(right, '5.6.7.8'), env, dexieOk(), t0 + 1000)).status).toBe(200)
    expect((await handleTokenRequest(post(right), env, dexieOk(), t0 + 16 * 60_000)).status).toBe(200)
  })

  it('reports a missing setup by variable name, and Dexie Cloud refusals as 502', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const right = { username: 'mrinmoy', password: PASSWORD, public_key: PUBLIC_KEY }
    expect((await handleTokenRequest(post(right), { ...env, DEXIE_CLOUD_CLIENT_SECRET: '' }, dexieOk())).status).toBe(500)
    expect(String(errors.mock.calls[0][0])).toContain('DEXIE_CLOUD_CLIENT_SECRET')
    expect(String(errors.mock.calls[0][0])).not.toContain('client-secret')

    const refused = vi.fn<typeof fetch>(async () => new Response('bad client', { status: 403 }))
    expect((await handleTokenRequest(post(right), env, refused)).status).toBe(502)
    errors.mockRestore()
  })
})
