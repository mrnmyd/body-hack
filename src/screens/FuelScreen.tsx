import { AlcoholCard, WaterCard } from '../components/fuel/DrinksCards.tsx'
import { MacroSummary } from '../components/fuel/MacroSummary.tsx'
import { MealCard } from '../components/fuel/MealCard.tsx'
import { RotationStrip, ShoppingList } from '../components/fuel/WeekPanels.tsx'
import { ScreenHeader } from '../components/ScreenHeader.tsx'
import { useDay } from '../db/useDay.ts'
import { weekdayMon0 } from '../lib/dates.ts'
import { alcoholKcal, dayPlan, otherAlcoholNights, sumMacros, weekStart } from '../lib/nutrition.ts'
import { useToday } from '../lib/useToday.ts'

export function FuelScreen() {
  const { today } = useToday()
  const plan = dayPlan(today)
  const { loading, daily, meals, week, updateDaily, saveMeal, updateMeal, removeMeal } = useDay(today)
  if (loading) return null

  const eaten = sumMacros(meals.flatMap((m) => m.items))
  const alcoholNight = !!daily.alcohol
  const dayLabel = new Date(`${today}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })

  return (
    <div className="flex flex-col gap-3.5">
      <ScreenHeader
        eyebrow={`${dayLabel} · ${plan.dietBreak ? 'diet break' : plan.restDay ? 'rest day' : 'training day'} · ${plan.kcalTarget.toLocaleString('en-US')} kcal target`}
        title="Fuel"
      />

      {plan.dietBreak && (
        <section className="rounded-2xl border border-cyan-line bg-cyan-deep px-4 py-3 text-[13px] leading-relaxed text-ink-soft">
          <b className="text-ink">Diet-break week: about {plan.kcalTarget.toLocaleString('en-US')} kcal.</b> 100 g more cooked rice at the main meal and a
          4 pm snack. Same foods, more of them: this is part of the plan, and the scale going up a little is water.
        </section>
      )}

      <MacroSummary eaten={eaten} alcoholKcal={alcoholKcal(daily.alcohol)} kcalTarget={plan.kcalTarget} />

      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-semibold">Meals</h2>
        <span className="text-right text-xs text-muted">until 1 pm: water, black tea or coffee</span>
      </div>

      {plan.slots.map((slot) => (
        <MealCard
          key={`${today}-${slot.slot}-${alcoholNight}`}
          plan={slot}
          log={meals.find((m) => m.slot === slot.slot)}
          alcoholNight={alcoholNight}
          onSave={(templateId, items) => void saveMeal(slot.slot, templateId, items)}
          onUpdate={(change) => void updateMeal(slot.slot, change)}
          onRemove={() => void removeMeal(slot.slot)}
          extra={
            slot.slot === 1 ? (
              <label className="flex min-h-10 items-center gap-3 rounded-xl bg-surface-2 px-3 text-[13px]">
                <input
                  type="checkbox"
                  checked={!!daily.creatine}
                  onChange={() => void updateDaily((d) => ({ ...d, creatine: !d.creatine }))}
                  className="size-5 accent-lime"
                />
                Creatine 3–5 g taken
              </label>
            ) : undefined
          }
        />
      ))}

      <WaterCard
        waterL={daily.waterL ?? 0}
        onAdd={(litres) => void updateDaily((d) => ({ ...d, waterL: Math.max(0, (d.waterL ?? 0) + litres) }))}
      />

      <AlcoholCard
        alcohol={daily.alcohol}
        otherNights={otherAlcoholNights(today, week)}
        onChange={(change) => void updateDaily((d) => ({ ...d, alcohol: change(d.alcohol) }))}
      />

      <RotationStrip todayIdx={weekdayMon0(today)} />

      <ShoppingList key={weekStart(today)} weekOf={weekStart(today)} dietBreak={plan.dietBreak} />

      <section className="rounded-2xl border border-line px-3.5 py-3 text-xs leading-relaxed text-muted">
        Hungry between 1 and 6 pm? Cucumber, black tea or water. Finish meal 3 at least 1.5 h before bed. Weigh, don't
        guess: meat raw, rice cooked, oats, soya and dal dry.
      </section>
    </div>
  )
}
