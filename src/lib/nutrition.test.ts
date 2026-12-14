import { describe, expect, it } from 'vitest'
import { getFood } from '../data/foods.ts'
import { MEAL_TEMPLATES, type MealTemplateId } from '../data/meals.ts'
import {
  alcoholKcal,
  dayPlan,
  describeItem,
  macrosFor,
  otherAlcoholNights,
  sumMacros,
  templateItems,
  weekStart,
} from './nutrition.ts'

const total = (id: MealTemplateId, opts?: { alcoholNight?: boolean }) => sumMacros(templateItems(id, opts))

describe('diet data matches docs/diet-plan.md', () => {
  it('meal 1 is ~615 kcal and ~38 g protein', () => {
    const t = total('oats-eggs')
    expect(t.kcal).toBeGreaterThan(590)
    expect(t.kcal).toBeLessThan(640)
    expect(t.proteinG).toBeGreaterThan(36)
  })

  it('meal 2 is ~245 kcal / ~13 g protein, and the curd swap ~195 / ~6', () => {
    expect(total('eggs-banana').kcal).toBeCloseTo(249, -1)
    expect(total('eggs-banana').proteinG).toBeCloseTo(13.9, 0)
    expect(total('curd-banana').kcal).toBeCloseTo(195, -1)
  })

  it('meal 3 is ~950 kcal and ~90 g protein', () => {
    const t = total('chicken-soya')
    expect(t.kcal).toBeCloseTo(950, -1)
    expect(t.proteinG).toBeGreaterThan(88)
  })

  it('a training day lands on the targets: ~1,810 kcal, ~142 g protein, ~58 g fat, ~180 g carbs', () => {
    const day = sumMacros(dayPlan('2026-12-14').slots.map((s) => total(s.defaultTemplate)))
    expect(day.kcal).toBeGreaterThan(1780)
    expect(day.kcal).toBeLessThan(1850)
    expect(day.proteinG).toBeGreaterThan(138)
    expect(day.fatG).toBeGreaterThan(52)
    expect(day.fatG).toBeLessThan(64)
    expect(day.carbsG).toBeGreaterThan(160)
    expect(day.carbsG).toBeLessThan(190)
  })

  it('every template uses known foods', () => {
    for (const t of Object.values(MEAL_TEMPLATES)) for (const i of t.items) expect(() => getFood(i.foodId)).not.toThrow()
  })
})

describe('dayPlan', () => {
  it('follows the meal 3 rotation', () => {
    const meal3 = (date: string) => dayPlan(date).slots[2].defaultTemplate
    expect(meal3('2026-12-14')).toBe('chicken-soya') // Mon
    expect(meal3('2026-12-16')).toBe('air-fryer-chicken') // Wed
    expect(meal3('2026-12-18')).toBe('rohu-curry') // Fri
    expect(meal3('2026-12-19')).toBe('pork-thali') // Sat
    expect(meal3('2026-12-20')).toBe('egg-curry') // Sun
  })

  it('uses the rest-day variant on Sunday', () => {
    const sun = dayPlan('2026-12-20')
    expect(sun.restDay).toBe(true)
    expect(sun.kcalTarget).toBe(1700)
    expect(sun.slots[1]).toMatchObject({ title: 'Snack', defaultTemplate: 'curd-cucumber' })
    expect(sun.slots[2].options).toContain('chicken-rest-day')
  })

  it('keeps rest-day templates off training days and puts the default first', () => {
    const mon = dayPlan('2026-12-14')
    expect(mon.kcalTarget).toBe(1800)
    expect(mon.slots[1].options).not.toContain('curd-cucumber')
    expect(mon.slots[2].options[0]).toBe('chicken-soya')
    expect(new Set(mon.slots[2].options).size).toBe(mon.slots[2].options.length)
  })
})

describe('alcohol nights', () => {
  it('drop rice and dal from meal 3 but keep the protein', () => {
    const items = templateItems('chicken-soya', { alcoholNight: true }).map((i) => i.foodId)
    expect(items).not.toContain('rice')
    expect(items).not.toContain('dal')
    expect(items).toContain('chicken')
    expect(templateItems('oats-eggs', { alcoholNight: true })).toHaveLength(3)
  })

  it('count the drinks', () => {
    expect(alcoholKcal({ pegs: 2, beers: 1 })).toBe(350)
    expect(alcoholKcal(undefined)).toBe(0)
  })

  it('flag a second alcohol night in the same Monday–Sunday week', () => {
    const logs = [
      { date: '2026-12-15', alcohol: { pegs: 2, beers: 0 } },
      { date: '2026-12-21', alcohol: { pegs: 1, beers: 0 } },
      { date: '2026-12-17' },
    ]
    expect(weekStart('2026-12-20')).toBe('2026-12-14')
    expect(otherAlcoholNights('2026-12-19', logs)).toEqual(['2026-12-15'])
    expect(otherAlcoholNights('2026-12-15', logs)).toEqual([])
  })
})

describe('items', () => {
  it('scales per 100 g, per piece and per teaspoon', () => {
    expect(macrosFor('rice', 200).kcal).toBe(260)
    expect(macrosFor('egg', 4).proteinG).toBeCloseTo(25.2)
    expect(macrosFor('mustard-oil', 2).fatG).toBe(10)
  })

  it('describes items with the weighing state', () => {
    expect(describeItem('oats', 50)).toBe('50 g oats (dry)')
    expect(describeItem('egg', 4)).toBe('4 eggs')
    expect(describeItem('banana', 1)).toBe('1 banana')
    expect(describeItem('mustard-oil', 2)).toBe('2 tsp mustard oil')
  })
})
