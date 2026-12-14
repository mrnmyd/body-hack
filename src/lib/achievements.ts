import { HABITS, PROFILE, stepsTarget } from '../data/profile.ts'
import type { Measurement } from '../db/db.ts'
import { waistToHeight } from './bodyFat.ts'
import type { ISODate } from './dates.ts'
import { bodyFatHistory } from './journey.ts'
import { allMealsLogged, weekStart } from './nutrition.ts'
import { streakFor } from './progress.ts'
import { questsFor, type DayData } from './quests.ts'
import { weekNumber } from './schedule.ts'
import { rollingAverage } from './trend.ts'

/**
 * Achievements are derived from the logs like XP, never stored, and each maps to a plan target.
 * None can be lost for good by a bad week: they reward reaching a target, not a perfect record.
 */

export type Achievement = {
  id: string
  /** Short badge text, 1–4 characters. */
  mark: string
  label: string
  detail: string
  earnedOn?: ISODate
  /** How close an unearned one is, e.g. "4 / 7 days". */
  progress?: string
}

/** Epley estimate of a one-rep max. */
export const e1rm = (kg: number, reps: number) => kg * (1 + reps / 30)

/** The starting bench from intake: 100 kg × 3. */
const START_BENCH_E1RM = e1rm(100, 3)

type Ctx = { days: DayData[]; measurements: Measurement[]; today: ISODate }

/** First date with `n` qualifying days in a row, plus the best run so far. */
function runOf(days: DayData[], ok: (d: DayData) => boolean, n: number) {
  let run = 0
  let best = 0
  for (const d of days) {
    run = ok(d) ? run + 1 : 0
    best = Math.max(best, run)
    if (run === n) return { earnedOn: d.date, best: n }
  }
  return { earnedOn: undefined, best }
}

/** First date the 7-day trend reached `kg` or lower. */
function trendAtOrBelow(trend: { date: ISODate; weightKg: number }[], kg: number) {
  return trend.find((t) => t.weightKg <= kg)?.date
}

export function achievementsFor({ days, measurements, today }: Ctx): Achievement[] {
  const quests = days.map((d) => ({ date: d.date, quests: questsFor(d) }))
  const sessions = days.filter((d) => d.workout?.completed).map((d) => d.date)
  const streak = streakFor(days, today)
  const firstStreak = (n: number) => streak.history.find((h) => h.current >= n)?.date
  const weighIns = days.flatMap((d) => (d.daily?.weightKg !== undefined ? [{ date: d.date, weightKg: d.daily.weightKg }] : []))
  const trend = rollingAverage(weighIns)
  const trendNow = trend.at(-1)?.weightKg
  const checkIns = [...measurements].sort((a, b) => a.date.localeCompare(b.date))
  const waists = checkIns.filter((m) => m.waistIn !== undefined) as (Measurement & { waistIn: number })[]
  const bestWaist = waists.length ? Math.min(...waists.map((m) => m.waistIn)) : PROFILE.start.waistIn
  const bf = bodyFatHistory(measurements)
  const sets = days.flatMap((d) => (d.workout?.sets ?? []).map((s) => ({ ...s, date: d.date })))

  const out: Achievement[] = []
  const add = (a: Achievement) => out.push(a)
  const trendText = trendNow === undefined ? 'No weigh-ins yet' : `Trend ${trendNow.toFixed(1)} kg`

  // Training
  add({ id: 'first-session', mark: '1', label: 'First session', detail: 'Finish your first session.', earnedOn: sessions[0] })
  const perfect = quests.find((q) => q.quests.every((x) => x.done))
  add({ id: 'perfect-day', mark: '★', label: 'Perfect day', detail: 'Every quest done in one day.', earnedOn: perfect?.date })
  const weeks = new Map<ISODate, ISODate[]>()
  for (const s of sessions) weeks.set(weekStart(s), [...(weeks.get(weekStart(s)) ?? []), s])
  const fullWeek = [...weeks.values()].find((w) => w.length >= 6)
  const bestWeek = Math.max(0, ...[...weeks.values()].map((w) => w.length))
  add({
    id: 'perfect-week',
    mark: '6/6',
    label: 'Perfect week',
    detail: 'All six sessions in one Monday–Sunday week.',
    earnedOn: fullWeek?.[5],
    progress: `Best week ${bestWeek} / 6`,
  })
  add({
    id: 'sessions-24',
    mark: '24',
    label: '24 sessions',
    detail: 'Four weeks of the plan, however long it takes.',
    earnedOn: sessions[23],
    progress: `${sessions.length} / 24`,
  })
  const rehabDays = quests.filter((q) => q.quests.some((x) => x.id === 'rehab' && x.done)).map((q) => q.date)
  add({
    id: 'rehab-20',
    mark: 'R20',
    label: 'Shoulder guard',
    detail: 'Rehab sets done in 20 sessions.',
    earnedOn: rehabDays[19],
    progress: `${rehabDays.length} / 20`,
  })
  const bench = sets.filter((s) => s.exerciseId === 'bench-press')
  const bestBench = Math.max(0, ...bench.map((s) => e1rm(s.weightKg, s.reps)))
  add({
    id: 'bench-pr',
    mark: 'PR',
    label: 'Bench PR',
    detail: 'Beat your 100 kg × 3 starting bench (estimated 1RM above 110 kg).',
    earnedOn: bench.find((s) => e1rm(s.weightKg, s.reps) > START_BENCH_E1RM)?.date,
    progress: bench.length ? `Best e1RM ${bestBench.toFixed(1)} kg` : undefined,
  })
  const pullups = sets.filter((s) => s.exerciseId === 'pull-up' && s.weightKg === 0)
  add({
    id: 'pullups-8',
    mark: '8',
    label: '8 pull-ups',
    detail: '8 clean pull-ups at bodyweight, no assistance.',
    earnedOn: pullups.find((s) => s.reps >= 8)?.date,
    progress: pullups.length ? `Best ${Math.max(...pullups.map((s) => s.reps))} at bodyweight` : undefined,
  })

  // Streaks
  for (const n of [7, 14, 30, 60]) {
    add({
      id: `streak-${n}`,
      mark: String(n),
      label: `${n}-day streak`,
      detail: `Keep ${n} days in a row (shields count).`,
      earnedOn: firstStreak(n),
      progress: `Best ${streak.best}`,
    })
  }

  // Habits
  const habit = (id: string, mark: string, label: string, detail: string, ok: (d: DayData) => boolean) => {
    const r = runOf(days, ok, 7)
    add({ id, mark, label, detail, earnedOn: r.earnedOn, progress: `Best ${r.best} / 7 days` })
  }
  habit('fuel-week', 'F7', 'Fuel week', 'Every planned meal logged 7 days in a row.', (d) => allMealsLogged(d.date, d.meals))
  habit('steps-week', 'S7', 'Step week', "Hit the day's steps target 7 days in a row.", (d) => (d.daily?.steps ?? 0) >= stepsTarget(weekNumber(d.date)))
  habit('sleep-week', 'Z7', 'Sleep week', `${HABITS.sleepHoursMin} h or more of sleep 7 nights in a row.`, (d) => (d.daily?.sleepHours ?? 0) >= HABITS.sleepHoursMin)
  const waistCheckIns = checkIns.filter((m) => m.waistIn !== undefined && m.neckIn !== undefined)
  add({
    id: 'checkins-4',
    mark: 'C4',
    label: 'Four check-ins',
    detail: 'Four weekly check-ins with waist and neck.',
    earnedOn: waistCheckIns[3]?.date,
    progress: `${waistCheckIns.length} / 4`,
  })

  // Body
  const start = PROFILE.start.weightKg
  for (const kg of [2, 4, 6]) {
    add({
      id: `kg-${kg}`,
      mark: `−${kg}`,
      label: `−${kg} kg`,
      detail: `7-day trend ${kg} kg below the ${start} kg start.`,
      earnedOn: trendAtOrBelow(trend, start - kg),
      progress: trendText,
    })
  }
  add({ id: 'sub-80', mark: '<80', label: 'Sub-80', detail: '7-day trend under 80 kg.', earnedOn: trend.find((t) => t.weightKg < 80)?.date, progress: trendText })
  const goalKg = PROFILE.goal.weightKg.max
  add({
    id: 'goal-weight',
    mark: String(goalKg),
    label: 'Goal weight',
    detail: `7-day trend inside the ${PROFILE.goal.weightKg.min}–${goalKg} kg goal range.`,
    earnedOn: trendAtOrBelow(trend, goalKg),
    progress: trendText,
  })
  const waistProgress = `Best ${bestWaist} in`
  add({ id: 'waist-35', mark: '35', label: 'Waist < 35 in', detail: 'Waist under 35 in at a check-in.', earnedOn: waists.find((m) => m.waistIn < 35)?.date, progress: waistProgress })
  add({
    id: 'waist-33',
    mark: '33',
    label: 'Waist 33 in',
    detail: 'Waist at 33 in or less: the goal range.',
    earnedOn: waists.find((m) => m.waistIn <= PROFILE.goal.waistIn.max)?.date,
    progress: waistProgress,
  })
  add({
    id: 'wht-48',
    mark: '.48',
    label: 'Waist-to-height',
    detail: 'Waist-to-height ratio under 0.48.',
    earnedOn: waists.find((m) => waistToHeight(m.waistIn, PROFILE.heightCm) < 0.48)?.date,
    progress: `Now ${waistToHeight(waists.at(-1)?.waistIn ?? PROFILE.start.waistIn, PROFILE.heightCm).toFixed(3)}`,
  })
  add({
    id: 'ten-percent',
    mark: '10%',
    label: 'Ten percent',
    detail: '10% body fat on the Navy estimate. The final boss.',
    earnedOn: bf.find((p) => p.pct <= PROFILE.goal.bodyFatPct)?.date,
    progress: bf.length ? `Now ${bf.at(-1)!.pct.toFixed(1)}%` : undefined,
  })
  return out
}
