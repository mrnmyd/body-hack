import { useSyncExternalStore } from 'react'

/**
 * The rest timer is a timestamp, not a countdown, so it survives tab switches, the screen
 * locking and reloads. Stored in localStorage; only one timer runs at a time.
 */
export type Rest = { endsAt: number; totalSec: number; label: string }

const KEY = 'bodyhack.rest'
const listeners = new Set<() => void>()

function read(): Rest | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Rest) : null
  } catch {
    return null
  }
}

let current: Rest | null = read()

function emit(next: Rest | null) {
  current = next
  if (next) localStorage.setItem(KEY, JSON.stringify(next))
  else localStorage.removeItem(KEY)
  listeners.forEach((l) => l())
}

export function startRest(totalSec: number, label: string, now = Date.now()) {
  emit({ endsAt: now + totalSec * 1000, totalSec, label })
}

export function extendRest(seconds: number) {
  if (current) emit({ ...current, endsAt: current.endsAt + seconds * 1000, totalSec: current.totalSec + seconds })
}

export function clearRest() {
  emit(null)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useRest(): Rest | null {
  return useSyncExternalStore(subscribe, () => current)
}
