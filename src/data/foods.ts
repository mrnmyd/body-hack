/**
 * Foods from docs/diet-plan.md with approximate nutrition values (USDA and Indian food
 * composition figures). Weigh meat raw, rice cooked, and oats, soya and dal dry: the values
 * below are for exactly those states, so mixing them up gives wrong numbers.
 * Together they reproduce the plan's totals: a training day comes to ~1,820 kcal and ~145 g protein.
 */

export type Macros = { kcal: number; proteinG: number; fatG: number; carbsG: number }

export type FoodUnit = 'g' | 'ml' | 'piece' | 'tsp'

export type Food = {
  id: string
  name: string
  unit: FoodUnit
  /** The state the food is weighed in. */
  basis?: 'raw' | 'cooked' | 'dry'
  /** Per 100 g or 100 ml; per piece or teaspoon for those units. */
  per: Macros
  /** Stepper increment in the meal editor. */
  step: number
}

const m = (kcal: number, proteinG: number, fatG: number, carbsG: number): Macros => ({ kcal, proteinG, fatG, carbsG })

export const FOODS = {
  oats: { id: 'oats', name: 'Oats', unit: 'g', basis: 'dry', per: m(379, 13.2, 6.5, 67.7), step: 5 },
  'toned-milk': { id: 'toned-milk', name: 'Toned milk', unit: 'ml', per: m(58, 3.2, 3.0, 4.7), step: 50 },
  egg: { id: 'egg', name: 'Egg', unit: 'piece', per: m(72, 6.3, 4.8, 0.4), step: 1 },
  banana: { id: 'banana', name: 'Banana', unit: 'piece', per: m(105, 1.3, 0.4, 27), step: 1 },
  curd: { id: 'curd', name: 'Curd', unit: 'g', per: m(60, 3.1, 3.0, 4.7), step: 25 },
  cucumber: { id: 'cucumber', name: 'Cucumber', unit: 'g', per: m(15, 0.7, 0.1, 3.6), step: 50 },
  rice: { id: 'rice', name: 'Rice', unit: 'g', basis: 'cooked', per: m(130, 2.7, 0.3, 28.2), step: 25 },
  chicken: { id: 'chicken', name: 'Chicken, skinless', unit: 'g', basis: 'raw', per: m(125, 22, 3.6, 0), step: 25 },
  soya: { id: 'soya', name: 'Soya chunks', unit: 'g', basis: 'dry', per: m(345, 52, 0.5, 33), step: 5 },
  dal: { id: 'dal', name: 'Masoor or moong dal', unit: 'g', basis: 'dry', per: m(352, 24.6, 1.1, 60), step: 5 },
  veg: { id: 'veg', name: 'Vegetables or salad', unit: 'g', per: m(30, 1.5, 0.2, 5.5), step: 50 },
  'mustard-oil': { id: 'mustard-oil', name: 'Mustard oil', unit: 'tsp', per: m(44, 0, 5, 0), step: 0.5 },
  rohu: { id: 'rohu', name: 'Rohu fish', unit: 'g', basis: 'raw', per: m(97, 16.6, 1.4, 0), step: 25 },
  pork: { id: 'pork', name: 'Pork, leaner cuts', unit: 'g', basis: 'raw', per: m(250, 18, 19.5, 0), step: 25 },
} satisfies Record<string, Food>

export type FoodId = keyof typeof FOODS

export function getFood(id: string): Food {
  const food = (FOODS as Record<string, Food>)[id]
  if (!food) throw new Error(`Unknown food: ${id}`)
  return food
}

/** ~100 kcal per 30 ml peg of spirits; ~150 kcal per bottle of beer (docs/diet-plan.md). */
export const ALCOHOL_KCAL = { peg: 100, beer: 150 } as const
