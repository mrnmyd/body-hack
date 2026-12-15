#!/usr/bin/env node
// Prints the BODYHACK_PASSWORD_HASH value for Vercel. Usage: npm run hash-password
// The password is typed hidden and never written anywhere; only its scrypt hash is printed.
import { randomBytes, scrypt } from 'node:crypto'
import { pathToFileURL } from 'node:url'

export const MIN_LENGTH = 12
const N = 16384
const r = 8
const p = 1

/** `scrypt$N$r$p$<salt base64>$<hash base64>`, the format api/dexie-token.ts verifies. */
export function hashPassword(password, salt = randomBytes(16)) {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(`scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${key.toString('base64')}`),
    ),
  )
}

function askHidden(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process
    stdout.write(question)
    let value = ''
    stdin.setRawMode?.(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    // A paste arrives as one chunk, so read it character by character.
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n' || ch === '\u0004') {
          stdin.setRawMode?.(false)
          stdin.pause()
          stdin.off('data', onData)
          stdout.write('\n')
          return resolve(value)
        } else if (ch === '\u0003') {
          process.exit(130)
        } else if (ch === '\u007f') {
          value = value.slice(0, -1)
        } else {
          value += ch
        }
      }
    }
    stdin.on('data', onData)
  })
}

async function main() {
  const password = await askHidden('New BodyHack password: ')
  if (password.length < MIN_LENGTH) {
    console.error(`Use at least ${MIN_LENGTH} characters. A few random words make a good one.`)
    process.exit(1)
  }
  if ((await askHidden('Same password again: ')) !== password) {
    console.error('The two passwords differ. Nothing was printed.')
    process.exit(1)
  }
  console.log('\nPaste this as BODYHACK_PASSWORD_HASH in Vercel:\n')
  console.log(await hashPassword(password))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
