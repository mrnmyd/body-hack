import { createHash, scrypt, timingSafeEqual } from 'node:crypto'

/**
 * POST /api/dexie-token: the app's only server code (a Vercel function).
 *
 * Checks the owner's username and password, then asks Dexie Cloud for tokens for the one owner
 * account. The Dexie Cloud client secret lives only here (Vercel environment variables), so nobody
 * can get a token without the password, and there is no way to register. Body:
 * `{ username, password, public_key }`; public_key is the key Dexie generated on the phone.
 *
 * Environment (Vercel → Settings → Environment Variables):
 * - BODYHACK_USERNAME, BODYHACK_PASSWORD_HASH (from `npm run hash-password`)
 * - VITE_DEXIE_CLOUD_URL, DEXIE_CLOUD_CLIENT_ID, DEXIE_CLOUD_CLIENT_SECRET (from dexie-cloud.json and dexie-cloud.key)
 *
 * Self-contained on purpose (no imports from src/), so Vercel bundles it on its own.
 */

/** The Dexie Cloud user id. Fixed, so changing the username or password never orphans the data. */
export const OWNER_ID = 'bodyhack-owner'

export type TokenEnv = Partial<
  Record<'BODYHACK_USERNAME' | 'BODYHACK_PASSWORD_HASH' | 'VITE_DEXIE_CLOUD_URL' | 'DEXIE_CLOUD_CLIENT_ID' | 'DEXIE_CLOUD_CLIENT_SECRET', string>
>

const REQUIRED = ['BODYHACK_USERNAME', 'BODYHACK_PASSWORD_HASH', 'VITE_DEXIE_CLOUD_URL', 'DEXIE_CLOUD_CLIENT_ID', 'DEXIE_CLOUD_CLIENT_SECRET'] as const

/** Failed attempts per client address, per function instance. A brake, not a wall: the long password is the wall. */
const MAX_FAILURES = 10
const WINDOW_MS = 15 * 60_000
const failures = new Map<string, number[]>()

export function resetRateLimit() {
  failures.clear()
}

function recentFailures(ip: string, now: number) {
  const list = (failures.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  failures.set(ip, list)
  return list
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

function scryptAsync(password: string, salt: Buffer, keylen: number, opts: { N: number; r: number; p: number }) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, keylen, { ...opts, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key))),
  )
}

/** Stored format: `scrypt$N$r$p$<salt base64>$<hash base64>` (see scripts/hash-password.mjs). */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const [N, r, p] = parts.slice(1, 4).map(Number)
  const salt = Buffer.from(parts[4], 'base64')
  const expected = Buffer.from(parts[5], 'base64')
  if (!N || !r || !p || !salt.length || !expected.length) return false
  const actual = await scryptAsync(password, salt, expected.length, { N, r, p })
  return timingSafeEqual(actual, expected)
}

function sameText(a: string, b: string) {
  const digest = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(digest(a), digest(b))
}

const str = (v: unknown, max: number) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : undefined)

export async function handleTokenRequest(request: Request, env: TokenEnv, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<Response> {
  const missing = REQUIRED.filter((k) => !env[k])
  if (missing.length) {
    console.error(`dexie-token: missing environment variables: ${missing.join(', ')}`)
    return json(500, { error: 'Sign-in is not set up on the server yet.' })
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (recentFailures(ip, now).length >= MAX_FAILURES) return json(429, { error: 'Too many attempts. Try again later.' })

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return json(400, { error: 'Expected a JSON body.' })
  }
  const username = str(body?.username, 200)
  const password = str(body?.password, 1024)
  const publicKey = str(body?.public_key, 4096)
  if (!username || !password || !publicKey?.includes('PUBLIC KEY')) return json(400, { error: 'Expected username, password and public_key.' })

  // Always run the slow hash, so a wrong username takes as long as a wrong password.
  const passwordOk = await verifyPassword(password, env.BODYHACK_PASSWORD_HASH!)
  if (!sameText(username.trim().toLowerCase(), env.BODYHACK_USERNAME!.trim().toLowerCase()) || !passwordOk) {
    recentFailures(ip, now).push(now)
    return json(401, { error: 'Wrong username or password.' })
  }
  failures.delete(ip)

  const res = await fetchFn(`${env.VITE_DEXIE_CLOUD_URL!.replace(/\/$/, '')}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      scopes: ['ACCESS_DB'],
      public_key: publicKey,
      client_id: env.DEXIE_CLOUD_CLIENT_ID,
      client_secret: env.DEXIE_CLOUD_CLIENT_SECRET,
      claims: { sub: OWNER_ID, name: env.BODYHACK_USERNAME!.trim() },
    }),
  })
  if (!res.ok) {
    console.error(`dexie-token: Dexie Cloud refused the token request: ${res.status} ${await res.text().catch(() => '')}`)
    return json(502, { error: 'The sync server refused the sign-in.' })
  }
  return json(200, await res.json())
}

export function POST(request: Request): Promise<Response> {
  return handleTokenRequest(request, process.env as TokenEnv)
}
