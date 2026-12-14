import { useState, type ReactNode } from 'react'
import { getFood } from '../../data/foods.ts'
import { MEAL_TEMPLATES, type MealTemplateId } from '../../data/meals.ts'
import type { MealItem, MealLog } from '../../db/db.ts'
import { describeItem, item, sumMacros, templateItems, type SlotPlan } from '../../lib/nutrition.ts'
import { CheckButton } from '../CheckButton.tsx'

type Props = {
  plan: SlotPlan
  log?: MealLog
  alcoholNight: boolean
  onSave: (templateId: string | undefined, items: MealItem[]) => void
  /** Changes the logged meal's items based on the stored items. */
  onUpdate: (change: (items: MealItem[]) => MealItem[]) => void
  onRemove: () => void
  /** Extra row inside the card (creatine on meal 1). */
  extra?: ReactNode
}

/**
 * One meal slot. The day's template is pre-filled: one tap on ✓ logs it.
 * "Change" opens a template picker and gram steppers for when the meal was different.
 */
export function MealCard({ plan, log, alcoholNight, onSave, onUpdate, onRemove, extra }: Props) {
  const [templateId, setTemplateId] = useState<MealTemplateId>(plan.defaultTemplate)
  const [draft, setDraft] = useState<MealItem[] | null>(null)
  const [editing, setEditing] = useState(false)

  const logged = !!log
  const shownTemplateId = (log?.templateId as MealTemplateId | undefined) ?? templateId
  const template = MEAL_TEMPLATES[shownTemplateId]
  const items = log?.items ?? draft ?? templateItems(templateId, { alcoholNight, extraRiceG: plan.extraRiceG })
  const totals = sumMacros(items)

  function pickTemplate(id: MealTemplateId) {
    const next = templateItems(id, { alcoholNight, extraRiceG: plan.extraRiceG })
    if (logged) onSave(id, next)
    else {
      setTemplateId(id)
      setDraft(null)
    }
  }

  function changeQty(foodId: string, delta: number) {
    const change = (list: MealItem[]) =>
      list
        .map((i) => (i.foodId === foodId ? item(foodId, Math.max(0, Math.round((i.qty + delta) * 10) / 10)) : i))
        .filter((i) => i.qty > 0)
    if (logged) onUpdate(change)
    else setDraft((d) => change(d ?? templateItems(templateId, { alcoholNight, extraRiceG: plan.extraRiceG })))
  }

  function toggle() {
    if (logged) onRemove()
    else {
      onSave(templateId, items)
      setEditing(false)
    }
  }

  const treat = 'treat' in template && template.treat
  return (
    <section
      aria-label={`${plan.title}: ${template.name}`}
      className={`flex flex-col gap-2.5 rounded-[20px] border bg-surface p-3.5 ${logged ? 'border-[#2f4a1e]' : treat ? 'border-amber-line' : 'border-line'}`}
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted">
            {plan.time.toUpperCase()} · {plan.title.toUpperCase()}
            {treat && <span className="rounded bg-amber-deep px-1.5 py-px text-[10px] text-amber">PLANNED TREAT</span>}
          </div>
          <div className="text-[15px] font-semibold">{template.name}</div>
          <div className="text-xs text-muted">
            {Math.round(totals.kcal)} kcal · {Math.round(totals.proteinG)} g protein
            {alcoholNight && plan.slot === 3 && ' · no rice or dal tonight'}
          </div>
        </div>
        <CheckButton
          size="md"
          done={logged}
          next={false}
          onClick={toggle}
          label={logged ? `${plan.title} logged, tap to undo` : `Log ${plan.title}: ${template.name}`}
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {items.map((i) => (
          <span key={i.foodId} className="rounded-lg bg-surface-2 px-2 py-1 text-xs text-ink-soft">
            {describeItem(i.foodId, i.qty)}
          </span>
        ))}
      </div>

      {extra}

      <button
        type="button"
        onClick={() => setEditing((e) => !e)}
        aria-expanded={editing}
        className="self-start py-1 text-xs font-semibold text-cyan"
      >
        {editing ? 'Done' : logged ? 'Change what I ate' : 'Change'}
      </button>

      {editing && (
        <div className="flex flex-col gap-2.5 border-t border-line pt-2.5">
          {plan.options.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Meal">
              {plan.options.map((id) => {
                const active = id === shownTemplateId
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => pickTemplate(id)}
                    className={`min-h-9 rounded-xl border px-2.5 text-xs font-semibold ${active ? 'border-lime-line bg-lime-deep text-lime' : 'border-line-strong text-ink-soft'}`}
                  >
                    {MEAL_TEMPLATES[id].name}
                  </button>
                )
              })}
            </div>
          )}
          {items.map((i) => {
            const food = getFood(i.foodId)
            return (
              <div key={i.foodId} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-[13px]">{describeItem(i.foodId, i.qty)}</span>
                <button
                  type="button"
                  aria-label={`Less ${food.name}`}
                  onClick={() => changeQty(i.foodId, -food.step)}
                  className="size-10 rounded-[10px] bg-surface-2 text-lg"
                >
                  −
                </button>
                <button
                  type="button"
                  aria-label={`More ${food.name}`}
                  onClick={() => changeQty(i.foodId, food.step)}
                  className="size-10 rounded-[10px] bg-surface-2 text-lg"
                >
                  +
                </button>
              </div>
            )
          })}
          {'note' in template && template.note && <p className="text-xs leading-relaxed text-muted">{template.note}</p>}
        </div>
      )}
    </section>
  )
}
