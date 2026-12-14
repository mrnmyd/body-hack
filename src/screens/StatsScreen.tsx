import { useLiveQuery } from 'dexie-react-hooks'
import { AdherenceHeatmap, BodyTiles, CoachCard, HardSetsBars, MaintenanceCard, StrengthList } from '../components/stats/Panels.tsx'
import { WeightChart } from '../components/stats/WeightChart.tsx'
import { ScreenHeader } from '../components/ScreenHeader.tsx'
import { PROFILE } from '../data/profile.ts'
import { db } from '../db/db.ts'
import { usePlanDays } from '../db/usePlanDays.ts'
import { addDays, daysBetween, shortDate } from '../lib/dates.ts'
import { bodyFatHistory, currentBodyFat, START_BODY_FAT } from '../lib/journey.ts'
import { weekStart } from '../lib/nutrition.ts'
import { dayNumber } from '../lib/schedule.ts'
import {
  adherenceLevel,
  coach,
  FORECAST_DAYS,
  forecast,
  hardSets,
  learnedMaintenance,
  liftTrends,
  totals,
  weighInsOf,
} from '../lib/stats.ts'
import { rollingAverage } from '../lib/trend.ts'
import { useToday } from '../lib/useToday.ts'

const HEATMAP_WEEKS = 8

export function StatsScreen() {
  const { today } = useToday()
  const days = usePlanDays(today)
  const measurements = useLiveQuery(() => db.measurements.orderBy('date').toArray(), [])
  if (!days || !measurements) return null

  const weighIns = weighInsOf(days)
  const trend = rollingAverage(weighIns)
  const fc = forecast(weighIns, today)
  const lifts = liftTrends(days)
  const advice = coach(days, today, lifts)
  const history = bodyFatHistory(measurements)
  const latest = measurements.at(-1)
  const lastWithWaist = measurements.findLast((m) => m.waistIn !== undefined)
  const lastBia = measurements.findLast((m) => m.biaBodyFatPct !== undefined)

  // Last finished week's hard sets; during week 1, this week so far.
  const thisWeek = weekStart(today)
  const setsWeek = thisWeek > PROFILE.startDate ? addDays(thisWeek, -7) : thisWeek
  const finishedWeek = setsWeek < thisWeek

  const weeks = Array.from({ length: HEATMAP_WEEKS }, (_, i) => addDays(thisWeek, -7 * (HEATMAP_WEEKS - 1 - i)))
    .filter((start) => addDays(start, 6) >= PROFILE.startDate)
    .map((start) => ({
      start,
      days: Array.from({ length: 7 }, (_, i) => {
        const d = days.find((x) => x.date === addDays(start, i))
        return d && d.date <= today ? adherenceLevel(d) : null
      }),
    }))

  const day = dayNumber(today)
  const trendKg = trend.at(-1)?.weightKg
  const change = trendKg === undefined ? undefined : trendKg - PROFILE.start.weightKg
  const finish = fc.kind === 'projected' ? fc.likely : undefined
  const weeksLeft = finish ? Math.max(0, Math.round(daysBetween(today, finish) / 7)) : undefined

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader
        eyebrow={
          day < 1
            ? 'The plan starts Mon 14 Dec'
            : finish
              ? `Day ${day} of ~${daysBetween(PROFILE.startDate, finish) + 1} (likely)`
              : `Day ${day}`
        }
        title="Stats"
        aside={
          <span className="flex flex-col items-end pb-1">
            <span className="text-[11px] text-muted">To goal</span>
            <span className="font-display text-lg font-bold text-lime">
              {fc.kind === 'reached' ? 'In range' : weeksLeft !== undefined ? `${weeksLeft} weeks` : fc.kind === 'plan' ? '14–18 wk' : '–'}
            </span>
          </span>
        }
      />

      <WeightChart weighIns={weighIns} trend={trend} forecast={fc} today={today} />

      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="flex flex-col rounded-[18px] border border-line bg-surface px-2 py-3">
          <span className="font-display text-xl font-bold">{trendKg === undefined ? '–' : trendKg.toFixed(1)}</span>
          <span className="text-[11px] text-muted">trend kg</span>
        </div>
        <div className="flex flex-col rounded-[18px] border border-line bg-surface px-2 py-3">
          <span className={`font-display text-xl font-bold ${change === undefined ? '' : change <= 0 ? 'text-lime' : 'text-amber'}`}>
            {change === undefined ? '–' : `${change <= 0 ? '−' : '+'}${Math.abs(change).toFixed(1)}`}
          </span>
          <span className="text-[11px] text-muted">kg since day 1</span>
        </div>
        <div className="flex flex-col rounded-[18px] border border-line bg-surface px-2 py-3">
          <span className="font-display text-xl font-bold">
            {fc.kind === 'projected' ? shortDate(fc.likely) : fc.kind === 'reached' ? 'Now' : fc.kind === 'stalled' ? '–' : shortDate(fc.early)}
          </span>
          <span className="text-[11px] text-muted">{fc.kind === 'plan' ? 'plan estimate' : 'likely finish'}</span>
        </div>
      </div>
      <p className="-mt-1 text-[12px] leading-snug text-muted">
        {fc.kind === 'projected'
          ? `Losing ${Math.abs(fc.ratePerWeek).toFixed(1)} kg/week over the last ${FORECAST_DAYS} days; at that pace, ${shortDate(fc.early)}–${shortDate(fc.late)}. Week 1's fast drop is mostly water from cutting rice, so it counts half.`
          : fc.kind === 'stalled'
            ? `The trend isn't falling over the last ${FORECAST_DAYS} days, so there is no finish date yet. See the coach below.`
            : fc.kind === 'reached'
              ? 'The 7-day trend is inside the goal range. The real finish line is 10% body fat at a check-in.'
              : `The plan estimates 14–18 weeks (${shortDate(fc.early)}–${shortDate(fc.late)}). Your own projection starts after a week of weigh-ins.`}
      </p>

      <CoachCard coach={advice} />

      <BodyTiles
        bodyFat={currentBodyFat(history)}
        startBodyFat={START_BODY_FAT}
        bia={lastBia?.biaBodyFatPct}
        waistIn={lastWithWaist?.waistIn}
        measuredOn={latest?.date}
      />

      <MaintenanceCard maintenance={learnedMaintenance(days, today)} />

      <StrengthList lifts={lifts} />

      <HardSetsBars
        groups={hardSets(days, setsWeek)}
        title={finishedWeek ? `week of ${shortDate(setsWeek)}` : 'this week so far'}
        finished={finishedWeek}
      />

      <AdherenceHeatmap weeks={weeks} totals={totals(days, today)} />
    </div>
  )
}
