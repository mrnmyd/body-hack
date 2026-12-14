import { describe, expect, it } from 'vitest'
import type { MealLog, Measurement, WorkoutLog } from '../db/db.ts'
import { achievementsFor, e1rm } from './achievements.ts'
import { addDays } from './dates.ts'
import { bodyFatHistory, checkInStatus, currentBodyFat, leanness, STAGES, stagesFor, START_BODY_FAT } from './journey.ts'
import { templateItems } from './nutrition.ts'
import { planDays } from './progress.ts'
import { questsFor, type DayData } from './quests.ts'
import { emptyWorkoutLog } from './training.ts'

const MON = '2026-12-14'
const SUN = '2026-12-20'

describe('stages', () => {
  it('splits 22% to 10% into 12 one-point stages with five bosses', () => {
    expect(STAGES).toHaveLength(12)
    expect(STAGES[0]).toMatchObject({ n: 1, name: 'Wake-up Call', fromPct: 22, toPct: 21 })
    expect(STAGES[11]).toMatchObject({ n: 12, fromPct: 11, toPct: 10, boss: 'ten-percent' })
    expect(STAGES.filter((s) => s.boss).map((s) => s.n)).toEqual([2, 5, 6, 8, 12])
  })

  it('starts at stage 1 from the starting measurements (21.05%)', () => {
    expect(START_BODY_FAT).toBeCloseTo(21.05, 2)
    const s = stagesFor([])
    expect(s.find((x) => x.current)?.n).toBe(1)
    expect(s.filter((x) => x.cleared)).toHaveLength(0)
  })

  it('clears stages on the Navy estimate and dates each clear by the first check-in that got there', () => {
    const m: Measurement[] = [
      { date: '2027-01-03', waistIn: 36, neckIn: 16 },
      { date: '2026-12-20', waistIn: 36.5, neckIn: 16 },
      { date: '2027-01-10', waistIn: 36.25 }, // no neck: ignored
    ]
    const history = bodyFatHistory(m)
    expect(history.map((p) => p.date)).toEqual(['2026-12-20', '2027-01-03'])
    expect(currentBodyFat(history)).toBeCloseTo(19.22, 2)
    const s = stagesFor(history)
    expect(s.filter((x) => x.cleared).map((x) => [x.n, x.clearedOn])).toEqual([
      [1, '2026-12-20'],
      [2, '2027-01-03'],
    ])
    expect(s.find((x) => x.current)?.n).toBe(3)
  })

  it('maps body fat to avatar leanness', () => {
    expect(leanness(22)).toBe(0)
    expect(leanness(16)).toBe(0.5)
    expect(leanness(9)).toBe(1)
  })
})

const meals = (date: string): MealLog[] =>
  ([1, 2, 3] as const).map((slot) => ({ date, slot, items: templateItems(slot === 1 ? 'oats-eggs' : slot === 2 ? 'eggs-banana' : 'chicken-soya') }))

const workout = (date: string, extra: Partial<WorkoutLog> = {}): WorkoutLog => ({ ...emptyWorkoutLog(date, 'push-a'), completed: true, ...extra })

describe('Sunday check-in quest', () => {
  it('appears on Sundays only and is done by a check-in with waist and neck that week', () => {
    expect(questsFor({ date: MON, meals: [] }).map((q) => q.id)).not.toContain('checkin')
    const open = questsFor({ date: SUN, meals: [] }).find((q) => q.id === 'checkin')
    expect(open).toMatchObject({ done: false, xp: 40 })
    const done = questsFor({ date: SUN, meals: [], checkIn: { date: '2026-12-19', waistIn: 36.5, neckIn: 16 } })
    expect(done.find((q) => q.id === 'checkin')).toMatchObject({ done: true, detail: 'Waist 36.5 in, neck 16 in' })
  })
})

describe('achievementsFor', () => {
  const ids = (a: { id: string; earnedOn?: string }[]) => a.filter((x) => x.earnedOn).map((x) => x.id)

  it('lists 24 achievements, none earned on day one', () => {
    const a = achievementsFor({ days: [{ date: MON, meals: [] }], measurements: [], today: MON })
    expect(a).toHaveLength(24)
    expect(new Set(a.map((x) => x.id)).size).toBe(24)
    expect(ids(a)).toEqual([])
    expect(a.find((x) => x.id === 'sessions-24')?.progress).toBe('0 / 24')
  })

  it('earns training, habit and body achievements from the logs, with the date earned', () => {
    // A full first week: six sessions with rehab ticked, every meal, steps and sleep, weight falling.
    const days: DayData[] = planDays(SUN).map((date, i) => ({
      date,
      daily: { date, weightKg: 86 - i * 0.1, sleepHours: 7.5, steps: 9000, creatine: true, waterL: 3.5 },
      meals: meals(date),
      workout: date === SUN ? undefined : workout(date, { ticked: ['face-pull'] }),
    }))
    days[0].workout!.sets = [
      { exerciseId: 'bench-press', setNo: 1, weightKg: 92.5, reps: 6, asPlanned: false },
      { exerciseId: 'pull-up', setNo: 1, weightKg: 0, reps: 8, asPlanned: false },
    ]
    const measurements: Measurement[] = [{ date: SUN, waistIn: 34.75, neckIn: 16 }]
    const a = achievementsFor({ days, measurements, today: SUN })
    const got = Object.fromEntries(a.filter((x) => x.earnedOn).map((x) => [x.id, x.earnedOn]))
    expect(got).toMatchObject({
      'first-session': MON,
      'perfect-day': MON,
      'perfect-week': '2026-12-19',
      'bench-pr': MON,
      'pullups-8': MON,
      'streak-7': SUN,
      'fuel-week': SUN,
      'steps-week': SUN,
      'sleep-week': SUN,
      'kg-2': MON,
      'waist-35': SUN,
    })
    expect(got['kg-4']).toBeUndefined()
    expect(got['waist-33']).toBeUndefined()
    expect(e1rm(92.5, 6)).toBe(111)
  })

  it('shows progress on unearned ones', () => {
    const days: DayData[] = [MON, addDays(MON, 1)].map((date) => ({ date, meals: [], workout: workout(date) }))
    const a = achievementsFor({ days, measurements: [], today: addDays(MON, 1) })
    expect(a.find((x) => x.id === 'sessions-24')?.progress).toBe('2 / 24')
    expect(a.find((x) => x.id === 'perfect-week')?.progress).toBe('Best week 2 / 6')
    expect(a.find((x) => x.id === 'kg-2')?.progress).toBe('No weigh-ins yet')
  })
})

describe('checkInStatus', () => {
  it('counts down to Sunday and finds this week\'s check-in', () => {
    expect(checkInStatus(MON, [], [])).toMatchObject({ thisWeek: undefined, daysToSunday: 6, photosDue: true })
    const m = { date: '2026-12-19', waistIn: 36.5, neckIn: 16 }
    expect(checkInStatus(SUN, [m], []).thisWeek).toEqual(m)
    expect(checkInStatus('2026-12-21', [m], []).thisWeek).toBeUndefined() // a new week
  })

  it('asks for photos every two weeks, a day early allowed', () => {
    expect(checkInStatus(SUN, [], [SUN])).toMatchObject({ photosDue: false, photosInDays: 14 })
    expect(checkInStatus('2027-01-02', [], [SUN])).toMatchObject({ photosDue: true })
    expect(checkInStatus('2027-01-01', [], [SUN])).toMatchObject({ photosDue: false, photosInDays: 2 })
  })
})
