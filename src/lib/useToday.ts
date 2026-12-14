import { useSearchParams } from 'react-router'
import { toISODate, type ISODate } from './dates.ts'
import { useNow } from './useNow.ts'

const ISO = /^\d{4}-\d{2}-\d{2}$/

/**
 * Today's date as 'YYYY-MM-DD'. For testing, `?date=2027-01-04` pretends it's that day
 * (the tab bar drops the parameter, so add it to each screen's URL).
 */
export function useToday(): { today: ISODate; now: Date; overridden: boolean } {
  const now = useNow()
  const [params] = useSearchParams()
  const override = params.get('date')
  if (override && ISO.test(override)) return { today: override, now, overridden: true }
  return { today: toISODate(now), now, overridden: false }
}
