import type { FoodId } from './foods.ts'

/** Meal templates and the weekly rotation from docs/diet-plan.md. Update together with the doc. */

/** 1–3 every day; 4 is the extra snack of a diet-break week. */
export type MealSlot = 1 | 2 | 3 | 4

export type MealTemplate = {
  id: string
  slot: MealSlot
  name: string
  items: { foodId: FoodId; qty: number }[]
  note?: string
  /** The planned weekly treat: shown as an exception, never as a failure. */
  treat?: boolean
  /** Only offered on the rest day. */
  restDay?: boolean
}

const MEAL3_SIDES = [
  { foodId: 'soya', qty: 40 },
  { foodId: 'dal', qty: 30 },
  { foodId: 'veg', qty: 150 },
  { foodId: 'mustard-oil', qty: 2 },
] as const satisfies MealTemplate['items']

export const MEAL_TEMPLATES = {
  'oats-eggs': {
    id: 'oats-eggs',
    slot: 1,
    name: 'Protein oats + eggs',
    items: [
      { foodId: 'oats', qty: 50 },
      { foodId: 'toned-milk', qty: 250 },
      { foodId: 'egg', qty: 4 },
    ],
    note: '2 eggs whisked into the oats, 2 boiled on the side. Take creatine with this meal.',
  },
  'eggs-banana': {
    id: 'eggs-banana',
    slot: 2,
    name: '2 boiled eggs + banana',
    items: [
      { foodId: 'egg', qty: 2 },
      { foodId: 'banana', qty: 1 },
    ],
  },
  'oats-milk-banana': {
    id: 'oats-milk-banana',
    slot: 4,
    name: 'Oats + milk + banana',
    items: [
      { foodId: 'oats', qty: 50 },
      { foodId: 'toned-milk', qty: 250 },
      { foodId: 'banana', qty: 1 },
    ],
    note: 'Diet-break snack, about 4 pm. Same foods as meal 1, without the eggs.',
  },
  'curd-banana': {
    id: 'curd-banana',
    slot: 2,
    name: 'Curd + banana',
    items: [
      { foodId: 'curd', qty: 150 },
      { foodId: 'banana', qty: 1 },
    ],
  },
  'curd-cucumber': {
    id: 'curd-cucumber',
    slot: 2,
    name: 'Curd + cucumber',
    items: [
      { foodId: 'curd', qty: 150 },
      { foodId: 'cucumber', qty: 100 },
    ],
    restDay: true,
  },
  'chicken-soya': {
    id: 'chicken-soya',
    slot: 3,
    name: 'Chicken + soya curry',
    items: [{ foodId: 'rice', qty: 200 }, { foodId: 'chicken', qty: 250 }, ...MEAL3_SIDES],
    note: 'One-pot pressure-cooker curry. Batch-cook 2 days at a time.',
  },
  'air-fryer-chicken': {
    id: 'air-fryer-chicken',
    slot: 3,
    name: 'Air-fryer chicken + dal + cabbage',
    items: [{ foodId: 'rice', qty: 200 }, { foodId: 'chicken', qty: 250 }, ...MEAL3_SIDES],
    note: 'Curd marinade, 180°C for 18–22 min, flip halfway.',
  },
  'rohu-curry': {
    id: 'rohu-curry',
    slot: 3,
    name: 'Rohu fish curry + soya side',
    items: [{ foodId: 'rice', qty: 200 }, { foodId: 'rohu', qty: 300 }, ...MEAL3_SIDES],
  },
  'pork-thali': {
    id: 'pork-thali',
    slot: 3,
    name: 'Pork thali',
    items: [
      { foodId: 'pork', qty: 175 },
      { foodId: 'rice', qty: 150 },
      { foodId: 'dal', qty: 30 },
      { foodId: 'veg', qty: 150 },
      { foodId: 'mustard-oil', qty: 3 },
    ],
    note: 'The planned treat. One plate, no second helping, no fried sides. Skip the soya today.',
    treat: true,
  },
  'egg-curry': {
    id: 'egg-curry',
    slot: 3,
    name: 'Egg curry + soya bhuna',
    items: [{ foodId: 'egg', qty: 4 }, { foodId: 'rice', qty: 125 }, ...MEAL3_SIDES],
  },
  'chicken-rest-day': {
    id: 'chicken-rest-day',
    slot: 3,
    name: 'Chicken + soya curry (rest day)',
    items: [{ foodId: 'rice', qty: 125 }, { foodId: 'chicken', qty: 250 }, ...MEAL3_SIDES],
    restDay: true,
  },
} as const satisfies Record<string, MealTemplate>

export type MealTemplateId = keyof typeof MEAL_TEMPLATES

/** Meal 3 by weekday, Monday first. */
export const MEAL3_ROTATION: readonly MealTemplateId[] = [
  'chicken-soya',
  'chicken-soya',
  'air-fryer-chicken',
  'chicken-soya',
  'rohu-curry',
  'pork-thali',
  'egg-curry',
]

/** Foods dropped from meal 3 on an alcohol night (keep the protein). */
export const ALCOHOL_NIGHT_DROPS: readonly FoodId[] = ['rice', 'dal']

export const SHOPPING_LIST: readonly string[] = [
  'Eggs: ~42 (3½ dozen)',
  'Oats: 350 g',
  'Toned milk: ~1.75 L',
  'Bananas: 6–7',
  'Rice: ~500 g raw',
  'Chicken: ~1.5 kg skinless (or a ~2 kg whole chicken, skin removed)',
  'Rohu fish: 300 g',
  'Pork: 200 g',
  'Soya chunks: 250 g pack',
  'Masoor or moong dal: 250 g',
  'Curd: 500 g',
  'Vegetables: 1 cabbage, 4–5 cucumbers, 1 kg tomatoes, 1 kg onions, 500 g frozen peas',
  'Ginger, garlic, chillies, lemons',
]

/** Extra for a diet-break week: 7 snacks (50 g oats, 250 ml milk, 1 banana) and 100 g more cooked rice a day. */
export const DIET_BREAK_SHOPPING: readonly string[] = [
  'Diet break: oats +350 g',
  'Diet break: toned milk +1.75 L',
  'Diet break: bananas +7',
  'Diet break: rice +250 g raw',
]
