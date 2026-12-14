/** Seed values from docs/intake.md and docs/app-notes.md §4. */
export const PROFILE = {
  name: 'Mrinmoy',
  sex: 'male',
  birthday: '1996-12-31',
  heightCm: 179,
  startDate: '2026-12-14',
  start: {
    weightKg: 88.2,
    waistIn: 37,
    neckIn: 16,
    chestIn: 42,
    bicepsIn: 15,
    thighsIn: 23,
  },
  goal: {
    bodyFatPct: 10,
    weightKg: { min: 76, max: 78 },
    waistIn: { min: 32, max: 33 },
  },
} as const

/** Daily targets from docs/diet-plan.md. */
export const DIET_TARGETS = {
  kcal: 1800,
  kcalFloor: 1700,
  /** Diet-break week (every 8 weeks, with the deload): ~2,400 kcal via more rice and one extra meal. */
  dietBreakKcal: 2400,
  dietBreakExtraRiceG: 100,
  proteinG: 142,
  fatG: 58,
  carbsG: 180,
  waterL: { min: 3, max: 4 },
} as const

/** Daily habits from docs/training-plan.md and docs/intake.md §5. */
export const HABITS = {
  sleepHoursMin: 7,
  waterLMin: 3,
  /**
   * Steps ramp from ~3k to 8–10k over 2–3 weeks. The plan gives no weekly numbers;
   * these steps are the app's interpretation.
   */
  stepsByWeek: [5000, 6500, 8000],
} as const

export function stepsTarget(week: number): number {
  const ramp = HABITS.stepsByWeek
  return ramp[Math.min(Math.max(week, 1), ramp.length) - 1]
}
