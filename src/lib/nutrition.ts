import { DIET_TARGETS } from '../data/profile.ts'
import { ALCOHOL_KCAL, getFood, type Macros } from '../data/foods.ts'
import {
  ALCOHOL_NIGHT_DROPS,
  MEAL3_ROTATION,
  MEAL_TEMPLATES,
  type MealSlot,
  type MealTemplate,
  type MealTemplateId,
} from '../data/meals.ts'
import type { Alcohol, MealItem } from '../db/db.ts'
import { addDays, daysBetween, weekdayMon0, type ISODate } from './dates.ts'
import { phaseFor, sessionFor } from './schedule.ts'

export const ZERO: Macros = { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 }

export function macrosFor(foodId: string, qty: number): Macros {
  const food = getFood(foodId)
  const factor = food.unit === 'g' || food.unit === 'ml' ? qty / 100 : qty
  return {
    kcal: food.per.kcal * factor,
    proteinG: food.per.proteinG * factor,
    fatG: food.per.fatG * factor,
    carbsG: food.per.carbsG * factor,
  }
}

export function item(foodId: string, qty: number): MealItem {
  return { foodId, qty, ...macrosFor(foodId, qty) }
}

export function sumMacros(list: Macros[]): Macros {
  return list.reduce(
    (t, x) => ({
      kcal: t.kcal + x.kcal,
      proteinG: t.proteinG + x.proteinG,
      fatG: t.fatG + x.fatG,
      carbsG: t.carbsG + x.carbsG,
    }),
    ZERO,
  )
}

export type ItemOpts = {
  alcoholNight?: boolean
  /** Diet break: cooked rice added to the main meal's rice. */
  extraRiceG?: number
}

export function templateItems(id: MealTemplateId, opts: ItemOpts = {}): MealItem[] {
  const t: MealTemplate = MEAL_TEMPLATES[id]
  return t.items
    .filter((i) => !(opts.alcoholNight && t.slot === 3 && ALCOHOL_NIGHT_DROPS.includes(i.foodId)))
    .map((i) => item(i.foodId, i.foodId === 'rice' && t.slot === 3 ? i.qty + (opts.extraRiceG ?? 0) : i.qty))
}

export function alcoholKcal(alcohol: Alcohol | undefined): number {
  if (!alcohol) return 0
  return alcohol.pegs * ALCOHOL_KCAL.peg + alcohol.beers * ALCOHOL_KCAL.beer
}

export type SlotPlan = {
  slot: MealSlot
  time: string
  title: string
  defaultTemplate: MealTemplateId
  /** The default first, then the other templates for the slot that suit the day. */
  options: MealTemplateId[]
  /** Diet break: cooked rice added to whichever main meal is picked. */
  extraRiceG?: number
}

export type DayPlan = { restDay: boolean; dietBreak: boolean; kcalTarget: number; slots: SlotPlan[] }

function optionsFor(slot: MealSlot, restDay: boolean, first: MealTemplateId): MealTemplateId[] {
  const all = (Object.values(MEAL_TEMPLATES) as MealTemplate[])
    .filter((t) => t.slot === slot && (restDay || !t.restDay))
    .map((t) => t.id as MealTemplateId)
  return [first, ...all.filter((id) => id !== first)]
}

/**
 * The day's meal plan: training days (Mon–Sat), the Sunday rest-day variant, and the diet-break
 * week (every 8 weeks with the deload): 100 g more cooked rice at the main meal plus a 4 pm snack.
 */
export function dayPlan(date: ISODate): DayPlan {
  const restDay = sessionFor(date) === 'rest'
  const dietBreak = !!phaseFor(date).dietBreak
  const meal3 = MEAL3_ROTATION[weekdayMon0(date)]
  const meal2: MealTemplateId = restDay ? 'curd-cucumber' : 'eggs-banana'
  const snack: SlotPlan = {
    slot: 4,
    time: '4 PM',
    title: 'Diet-break snack',
    defaultTemplate: 'oats-milk-banana',
    options: optionsFor(4, restDay, 'oats-milk-banana'),
  }
  return {
    restDay,
    dietBreak,
    kcalTarget: dietBreak ? DIET_TARGETS.dietBreakKcal : restDay ? DIET_TARGETS.kcalFloor : DIET_TARGETS.kcal,
    slots: [
      { slot: 1, time: '1 PM', title: 'Meal 1', defaultTemplate: 'oats-eggs', options: optionsFor(1, restDay, 'oats-eggs') },
      ...(dietBreak ? [snack] : []),
      {
        slot: 2,
        time: restDay ? 'Afternoon' : '6:15 PM',
        title: restDay ? 'Snack' : 'Pre-workout',
        defaultTemplate: meal2,
        options: optionsFor(2, restDay, meal2),
      },
      {
        slot: 3,
        time: '9 PM',
        title: 'Main meal',
        defaultTemplate: meal3,
        options: optionsFor(3, restDay, meal3),
        extraRiceG: dietBreak ? DIET_TARGETS.dietBreakExtraRiceG : undefined,
      },
    ],
  }
}

/** Monday of the week containing `date`. */
export function weekStart(date: ISODate): ISODate {
  return addDays(date, -weekdayMon0(date))
}

/** Alcohol nights in the same Monday–Sunday week, other than `date` (limit: 1 per week). */
export function otherAlcoholNights(date: ISODate, logs: { date: ISODate; alcohol?: Alcohol }[]): ISODate[] {
  const start = weekStart(date)
  return logs
    .filter((l) => l.alcohol && l.date !== date)
    .filter((l) => {
      const d = daysBetween(start, l.date)
      return d >= 0 && d < 7
    })
    .map((l) => l.date)
}

/** "4 eggs", "50 g oats (dry)", "2 tsp mustard oil". */
export function describeItem(foodId: string, qty: number): string {
  const food = getFood(foodId)
  if (food.unit === 'piece') return `${qty} ${food.name.toLowerCase()}${qty === 1 ? '' : 's'}`
  const basis = food.basis ? ` (${food.basis})` : ''
  const unit = food.unit === 'tsp' ? 'tsp' : food.unit
  return `${Number.isInteger(qty) ? qty : qty.toFixed(1)} ${unit} ${food.name.toLowerCase()}${basis}`
}

/** The default items for a planned slot, with the day's alcohol-night and diet-break changes. */
export function slotItems(slot: SlotPlan, templateId: MealTemplateId, opts: { alcoholNight?: boolean } = {}): MealItem[] {
  return templateItems(templateId, { alcoholNight: opts.alcoholNight, extraRiceG: slot.extraRiceG })
}

/** Every planned slot of the day has a meal logged (3 slots, or 4 in a diet-break week). */
export function allMealsLogged(date: ISODate, meals: { slot: MealSlot }[]): boolean {
  return dayPlan(date).slots.every((s) => meals.some((m) => m.slot === s.slot))
}
