import { describe, expect, it } from 'vitest'
import type { MealLog, WorkoutLog } from '../db/db.ts'
import { addDays } from './dates.ts'
import { templateItems } from './nutrition.ts'
import { driftFor, levelFor, planDays, streakFor, totalXp, xpToReach } from './progress.ts'
import { isDayKept, nextUp, questsFor, XP, xpForDay, type DayData } from './quests.ts'
import { emptyWorkoutLog } from './training.ts'

const MON = '2026-12-14'
const SUN = '2026-12-20'

const meals = (date: string): MealLog[] =>
  ([1, 2, 3] as const).map((slot) => ({ date, slot, items: templateItems(slot === 1 ? 'oats-eggs' : slot === 2 ? 'eggs-banana' : 'chicken-soya') }))

const workout = (date: string, extra: Partial<WorkoutLog> = {}): WorkoutLog => ({
  ...emptyWorkoutLog(date, 'push-a'),
  completed: true,
  ...extra,
})

/** Everything done on a training day (Push A's rehab is the face pull, ticked). */
function perfect(date: string): DayData {
  return {
    date,
    daily: { date, weightKg: 88, sleepHours: 7.5, creatine: true, waterL: 3.5, steps: 9000 },
    meals: meals(date),
    workout: workout(date, { ticked: ['face-pull'] }),
  }
}

const empty = (date: string): DayData => ({ date, meals: [] })

describe('questsFor', () => {
  it('lists the training-day quests in day order', () => {
    expect(questsFor(empty(MON)).map((q) => q.id)).toEqual([
      'weigh',
      'sleep',
      'meal1',
      'creatine',
      'meal2',
      'train',
      'rehab',
      'meal3',
      'water',
      'steps',
    ])
  })

  it('has no training or rehab quest on the rest day, and no rehab on leg days', () => {
    expect(questsFor(empty(SUN)).map((q) => q.id)).not.toContain('train')
    const legs = questsFor(empty('2026-12-16')).map((q) => q.id)
    expect(legs).toContain('train')
    expect(legs).not.toContain('rehab')
  })

  it('uses the day plan for meal names and the week for the steps target', () => {
    const fri = questsFor(empty('2026-12-18'))
    expect(fri.find((q) => q.id === 'meal3')?.title).toBe('Main meal · Rohu fish curry + soya side')
    expect(fri.find((q) => q.id === 'steps')?.title).toBe('Steps 5,000')
    expect(questsFor(empty('2026-12-28')).find((q) => q.id === 'steps')?.title).toBe('Steps 8,000')
  })

  it('marks quests done from the logs', () => {
    const quests = questsFor(perfect(MON))
    expect(quests.every((q) => q.done)).toBe(true)
    // Every quest but the Sunday check-in and the diet-break snack, plus the perfect-day bonus.
    expect(xpForDay(quests)).toBe(Object.values(XP).reduce((a, b) => a + b, 0) - XP.checkin - XP.meal4)
  })

  it('needs 7 h of sleep and the rehab exercises themselves', () => {
    const day = perfect(MON)
    day.daily!.sleepHours = 6.5
    day.workout = workout(MON) // completed but face pull never ticked or logged
    const q = questsFor(day)
    expect(q.find((x) => x.id === 'sleep')?.done).toBe(false)
    expect(q.find((x) => x.id === 'rehab')?.done).toBe(false)
  })
})

describe('isDayKept', () => {
  it('requires the session on training days', () => {
    const day = perfect(MON)
    day.workout = undefined
    expect(isDayKept(questsFor(day))).toBe(false)
  })

  it('allows a few misses', () => {
    const day = perfect(MON)
    day.daily = { ...day.daily!, sleepHours: 6, steps: 2000 }
    expect(isDayKept(questsFor(day))).toBe(true)
  })

  it('keeps a pork-thali-and-drinks Saturday that follows the plan', () => {
    const sat = '2026-12-19'
    const day: DayData = {
      date: sat,
      daily: { date: sat, weightKg: 87, sleepHours: 7, creatine: true, waterL: 3, steps: 6000, alcohol: { pegs: 2, beers: 0 } },
      meals: meals(sat),
      workout: { ...emptyWorkoutLog(sat, 'legs-b'), completed: true },
    }
    expect(isDayKept(questsFor(day))).toBe(true)
  })
})

describe('nextUp', () => {
  it('picks the earliest due quest, and training once it is time', () => {
    const q = questsFor(empty(MON))
    expect(nextUp(q, 8)?.id).toBe('weigh')
    expect(nextUp(q, 19)?.id).toBe('train')
  })

  it('looks ahead when nothing is due yet', () => {
    const day = perfect(MON)
    day.meals = []
    day.daily!.creatine = false
    day.workout = undefined
    day.daily!.waterL = 0
    day.daily!.steps = 0
    expect(nextUp(questsFor(day), 9)?.id).toBe('meal1')
  })
})

describe('levels', () => {
  it('follows the mockup: level 7 at 2,100 XP, level 8 at 2,800', () => {
    expect(xpToReach(7)).toBe(2100)
    expect(xpToReach(8)).toBe(2800)
    expect(levelFor(0).level).toBe(1)
    expect(levelFor(2340)).toEqual({ level: 7, xp: 2340, levelStart: 2100, nextAt: 2800 })
  })
})

describe('streaks', () => {
  const days = (n: number, start = MON) => Array.from({ length: n }, (_, i) => addDays(start, i))

  it('counts kept days and does not break on an unfinished today', () => {
    const d = days(3).map(perfect)
    const today = addDays(MON, 3)
    expect(streakFor([...d, empty(today)], today).current).toBe(3)
  })

  it('resets on a missed day without a shield', () => {
    const d = [perfect(MON), empty('2026-12-15'), perfect('2026-12-16')]
    expect(streakFor(d, '2026-12-16')).toMatchObject({ current: 1, best: 1 })
  })

  it('earns a shield every 7 kept days and spends it on a miss', () => {
    const kept = days(7).map((date) => (date === SUN ? { ...perfect(date), workout: undefined } : perfect(date)))
    const miss = empty('2026-12-21')
    const after = perfect('2026-12-22')
    const s = streakFor([...kept, miss, after], '2026-12-22')
    expect(s).toMatchObject({ current: 8, shields: 0, shieldUsedOn: ['2026-12-21'] })
  })

  it('totals XP across days', () => {
    expect(totalXp([perfect(MON), empty('2026-12-15')])).toBe(xpForDay(questsFor(perfect(MON))))
  })

  it('lists plan days from the start', () => {
    expect(planDays('2026-12-16')).toEqual([MON, '2026-12-15', '2026-12-16'])
    expect(planDays('2026-12-10')).toEqual([])
  })
})

describe('driftFor', () => {
  it('is steady when everything is logged', () => {
    const d = planDays('2026-12-18').map(perfect)
    expect(driftFor(d, '2026-12-18')).toEqual({ level: 'steady', reasons: [] })
  })

  it('flags missed sessions and logging gaps', () => {
    const d = [perfect(MON), empty('2026-12-15'), empty('2026-12-16'), empty('2026-12-17'), empty('2026-12-18')]
    const drift = driftFor(d, '2026-12-18')
    expect(drift.level).toBe('drifting')
    expect(drift.reasons).toEqual([
      'Missed 3 sessions in the last 7 days',
      'Meals not fully logged on 3 of the last 3 days',
      'No weigh-in for 3 days',
    ])
  })

  it('flags a rising weight trend', () => {
    const d = planDays('2026-12-23').map((date, i) => {
      const day = perfect(date)
      if (date === SUN) day.workout = undefined
      day.daily!.weightKg = i < 5 ? 86 : 87
      return day
    })
    expect(driftFor(d, '2026-12-23').reasons).toEqual([expect.stringMatching(/^7-day weight trend up/)])
  })
})
