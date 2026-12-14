import { MEAL_TEMPLATES } from '../data/meals.ts'
import { HABITS, stepsTarget } from '../data/profile.ts'
import type { DailyLog, MealLog, Measurement, WorkoutLog } from '../db/db.ts'
import { weekdayMon0, type ISODate } from './dates.ts'
import { dayPlan, slotItems, sumMacros } from './nutrition.ts'
import { phaseFor, sessionFor, SESSION_NAMES, weekNumber, type Phase } from './schedule.ts'
import { emptyWorkoutLog, isExerciseDone, resolveSession } from './training.ts'

/**
 * Daily quests, derived from what is logged: nothing is stored about quests themselves,
 * so XP and streaks can always be recomputed and never double-count.
 * Every quest maps to a plan target, never to app usage.
 */

export type QuestId = 'weigh' | 'checkin' | 'sleep' | 'meal1' | 'creatine' | 'meal4' | 'meal2' | 'train' | 'rehab' | 'meal3' | 'water' | 'steps'

export type Quest = {
  id: QuestId
  title: string
  detail: string
  xp: number
  done: boolean
  /** Hour of the day the quest becomes relevant, for "Next up". */
  hour: number
}

export const XP: Record<QuestId, number> & { perfectDay: number } = {
  weigh: 20,
  checkin: 40,
  sleep: 20,
  meal1: 30,
  creatine: 10,
  meal4: 30,
  meal2: 30,
  train: 100,
  rehab: 40,
  meal3: 30,
  water: 20,
  steps: 30,
  perfectDay: 50,
}

export type DayData = {
  date: ISODate
  daily?: DailyLog
  meals: MealLog[]
  workout?: WorkoutLog
  /** The latest check-in in this day's Monday–Sunday week, on or before the day. */
  checkIn?: Measurement
  /** The day's training phase including early deloads; `phaseFor(date)` when absent. */
  phase?: Phase
}

const round = (n: number) => Math.round(n)

export function questsFor({ date, daily, meals, workout, checkIn, phase: dayPhase }: DayData): Quest[] {
  const plan = dayPlan(date)
  const phase = dayPhase ?? phaseFor(date)
  const sessionId = sessionFor(date)
  const quests: Quest[] = []
  const add = (q: Omit<Quest, 'xp'>) => quests.push({ ...q, xp: XP[q.id] })

  add({
    id: 'weigh',
    title: 'Morning weigh-in',
    detail: daily?.weightKg !== undefined ? `${daily.weightKg} kg` : 'Fasted, before food or water',
    done: daily?.weightKg !== undefined,
    hour: 6,
  })
  if (weekdayMon0(date) === 6) {
    add({
      id: 'checkin',
      title: 'Sunday check-in',
      detail: checkIn?.waistIn ? `Waist ${checkIn.waistIn} in, neck ${checkIn.neckIn ?? '?'} in` : 'Waist and neck, fasted, at the navel',
      done: !!checkIn?.waistIn && !!checkIn.neckIn,
      hour: 8,
    })
  }
  add({
    id: 'sleep',
    title: `Sleep ${HABITS.sleepHoursMin} h or more`,
    detail: daily?.sleepHours !== undefined ? `${daily.sleepHours} h last night` : 'How long did you sleep?',
    done: (daily?.sleepHours ?? 0) >= HABITS.sleepHoursMin,
    hour: 6,
  })

  for (const slot of plan.slots) {
    const id = `meal${slot.slot}` as const
    const log = meals.find((m) => m.slot === slot.slot)
    const templateId = (log?.templateId ?? slot.defaultTemplate) as keyof typeof MEAL_TEMPLATES
    const totals = sumMacros(log?.items ?? slotItems(slot, slot.defaultTemplate, { alcoholNight: !!daily?.alcohol }))
    add({
      id,
      title: `${slot.title} · ${MEAL_TEMPLATES[templateId].name}`,
      detail: `${round(totals.kcal)} kcal · ${round(totals.proteinG)} g protein`,
      done: !!log,
      hour: slot.slot === 1 ? 13 : slot.slot === 4 ? 16 : slot.slot === 2 ? (plan.restDay ? 16 : 18) : 21,
    })
    if (slot.slot === 1) {
      add({ id: 'creatine', title: 'Creatine 3–5 g', detail: 'With meal 1', done: !!daily?.creatine, hour: 13 })
    }
  }

  if (sessionId !== 'rest') {
    const exercises = resolveSession(sessionId, phase, workout?.swaps)
    const log = workout ?? emptyWorkoutLog(date, sessionId)
    // Insert training before meal 3: it happens at 7 pm.
    const meal3 = quests.findIndex((q) => q.id === 'meal3')
    const training: Quest[] = [
      {
        id: 'train',
        title: SESSION_NAMES[sessionId],
        detail: `${phase.kind === 'deload' ? 'Deload: half sets, RPE 6 · ' : ''}${exercises.length} exercises + ${phase.cardioMin} min incline walk`,
        xp: XP.train,
        done: !!workout?.completed,
        hour: 19,
      },
    ]
    const rehab = exercises.filter((rx) => rx.exercise.rehab)
    if (rehab.length) {
      training.push({
        id: 'rehab',
        title: 'Shoulder rehab sets',
        detail: rehab.map((rx) => rx.exercise.name.replace(/ \(.*\)$/, '').toLowerCase()).join(' · '),
        xp: XP.rehab,
        done: rehab.every((rx) => isExerciseDone(log, rx)),
        hour: 19,
      })
    }
    quests.splice(meal3, 0, ...training)
  }

  add({
    id: 'water',
    title: `Water ${HABITS.waterLMin} L or more`,
    detail: `${(daily?.waterL ?? 0).toFixed(2).replace(/0$/, '')} L so far`,
    done: (daily?.waterL ?? 0) >= HABITS.waterLMin,
    hour: 14,
  })
  const target = stepsTarget(weekNumber(date))
  add({
    id: 'steps',
    title: `Steps ${target.toLocaleString('en-US')}`,
    detail: daily?.steps !== undefined ? `${daily.steps.toLocaleString('en-US')} logged` : 'Enter from your phone tonight',
    done: (daily?.steps ?? 0) >= target,
    hour: 21,
  })
  return quests
}

export function xpForDay(quests: Quest[]): number {
  const earned = quests.filter((q) => q.done).reduce((n, q) => n + q.xp, 0)
  return earned + (quests.every((q) => q.done) ? XP.perfectDay : 0)
}

/**
 * A day is kept when the session is done (on training days) and at least 70% of the quests are.
 * Rest days, the pork thali and alcohol nights are part of the plan, so they never break it.
 */
export function isDayKept(quests: Quest[]): boolean {
  const train = quests.find((q) => q.id === 'train')
  if (train && !train.done) return false
  return quests.filter((q) => q.done).length / quests.length >= 0.7
}

/** The quest to show in "Next up": the earliest undone one whose time has come, else the next one coming. */
export function nextUp(quests: Quest[], hour: number): Quest | undefined {
  const open = quests.filter((q) => !q.done)
  const due = open.filter((q) => q.hour <= hour)
  // Training outranks everything once it's time.
  return due.find((q) => q.id === 'train') ?? due[0] ?? open.sort((a, b) => a.hour - b.hour)[0]
}
