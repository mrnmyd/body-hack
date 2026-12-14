import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback } from 'react'
import type { PlanSession } from '../data/sessions.ts'
import type { ISODate } from '../lib/dates.ts'
import { emptyWorkoutLog } from '../lib/training.ts'
import { db, type WorkoutLog } from './db.ts'

/**
 * Today's workout log (or an empty one) plus every earlier log, for pre-fills.
 * `update` applies a pure change inside a transaction, creating the log on first write.
 */
export function useWorkout(date: ISODate, sessionId: PlanSession['id']) {
  const data = useLiveQuery(async () => {
    const [log, history] = await Promise.all([
      db.workoutLogs.where('date').equals(date).first(),
      db.workoutLogs.where('date').below(date).toArray(),
    ])
    return { log, history }
  }, [date])

  const update = useCallback(
    (change: (log: WorkoutLog) => WorkoutLog) =>
      db.transaction('rw', db.workoutLogs, async () => {
        const existing = await db.workoutLogs.where('date').equals(date).first()
        await db.workoutLogs.put(change(existing ?? emptyWorkoutLog(date, sessionId)))
      }),
    [date, sessionId],
  )

  return {
    loading: data === undefined,
    log: data?.log ?? emptyWorkoutLog(date, sessionId),
    history: data?.history ?? [],
    update,
  }
}
