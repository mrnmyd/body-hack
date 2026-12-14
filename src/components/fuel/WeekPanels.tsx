import { useEffect, useState } from 'react'
import { DIET_BREAK_SHOPPING, MEAL3_ROTATION, SHOPPING_LIST, type MealTemplateId } from '../../data/meals.ts'

const SHORT: Record<MealTemplateId, string> = {
  'oats-eggs': 'Oats',
  'oats-milk-banana': 'Oats',
  'eggs-banana': 'Eggs',
  'curd-banana': 'Curd',
  'curd-cucumber': 'Curd',
  'chicken-soya': 'Chicken soya',
  'air-fryer-chicken': 'Air fry',
  'rohu-curry': 'Rohu fish',
  'pork-thali': 'Pork thali',
  'egg-curry': 'Egg curry',
  'chicken-rest-day': 'Chicken',
}
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']

export function RotationStrip({ todayIdx }: { todayIdx: number }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-base font-semibold">Meal 3 this week</h2>
      <ol className="grid grid-cols-7 gap-1.5">
        {MEAL3_ROTATION.map((id, i) => {
          const tone =
            i === todayIdx
              ? 'bg-lime font-bold text-ground'
              : id === 'pork-thali'
                ? 'border border-amber-line bg-amber-deep text-[#ffd79a]'
                : 'bg-surface text-ink-soft'
          return (
            <li key={DAYS[i]} aria-current={i === todayIdx ? 'date' : undefined} className={`rounded-xl px-0.5 py-2 text-center text-[10px] leading-snug ${tone}`}>
              {DAYS[i]}
              <br />
              {SHORT[id]}
            </li>
          )
        })}
      </ol>
      <p className="text-xs text-muted">Saturday's pork thali is a planned treat. It never breaks a streak.</p>
    </section>
  )
}

/** Weekly shopping list from the diet plan. Ticks are kept per week on this device. */
export function ShoppingList({ weekOf, dietBreak = false }: { weekOf: string; dietBreak?: boolean }) {
  const key = `bodyhack.shopping.${weekOf}`
  const list = dietBreak ? [...SHOPPING_LIST, ...DIET_BREAK_SHOPPING] : SHOPPING_LIST
  const [open, setOpen] = useState(false)
  const [ticked, setTicked] = useState<string[]>(() => JSON.parse(localStorage.getItem(key) ?? '[]') as string[])

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(ticked))
  }, [key, ticked])

  const toggle = (item: string) => setTicked((t) => (t.includes(item) ? t.filter((x) => x !== item) : [...t, item]))

  return (
    <section className="rounded-2xl border border-line bg-surface">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-[52px] w-full items-center gap-2 px-3.5 text-left text-[13px] font-semibold"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#c3ccd9" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M3 6h18M6 6l1 14h10l1-14M9 10v6M15 10v6" />
        </svg>
        <span className="flex-1">Shopping list</span>
        <span className="text-xs font-normal text-muted">
          {ticked.length}/{list.length}
        </span>
      </button>
      {open && (
        <ul className="flex flex-col gap-1 px-3.5 pb-3.5">
          {list.map((item) => (
            <li key={item}>
              <label className="flex min-h-10 items-center gap-3 text-[13px]">
                <input type="checkbox" checked={ticked.includes(item)} onChange={() => toggle(item)} className="size-5 accent-lime" />
                <span className={ticked.includes(item) ? 'text-muted line-through' : ''}>{item}</span>
              </label>
            </li>
          ))}
          <li className="pt-1 text-xs text-muted">Sunday prep: boil 12–14 eggs, marinate the chicken in 2 batches, pressure-cook dal for 3–4 days.</li>
        </ul>
      )}
    </section>
  )
}
