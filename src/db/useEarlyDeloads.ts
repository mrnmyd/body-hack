import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback } from 'react'
import type { ISODate } from '../lib/dates.ts'
import { db } from './db.ts'

/** Start dates of deloads begun early from Train, plus start and cancel. */
export function useEarlyDeloads() {
  const deloads = useLiveQuery(async () => (await db.deloads.toArray()).map((d) => d.from), [])
  const start = useCallback((from: ISODate) => db.deloads.put({ from }), [])
  const cancel = useCallback((from: ISODate) => db.deloads.delete(from), [])
  return { deloads, start, cancel }
}
