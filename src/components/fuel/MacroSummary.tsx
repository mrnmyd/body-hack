import type { Macros } from '../../data/foods.ts'
import { DIET_TARGETS } from '../../data/profile.ts'

type Props = { eaten: Macros; alcoholKcal: number; kcalTarget: number }

const R = 50
const CIRC = 2 * Math.PI * R

/** Calorie ring plus protein, carb and fat bars. Alcohol counts towards calories. */
export function MacroSummary({ eaten, alcoholKcal, kcalTarget }: Props) {
  const kcal = Math.round(eaten.kcal + alcoholKcal)
  const left = kcalTarget - kcal
  const bars = [
    { label: 'Protein', value: eaten.proteinG, target: DIET_TARGETS.proteinG, color: 'bg-lime' },
    { label: 'Carbs', value: eaten.carbsG, target: DIET_TARGETS.carbsG, color: 'bg-amber' },
    { label: 'Fat', value: eaten.fatG, target: DIET_TARGETS.fatG, color: 'bg-cyan' },
  ]
  return (
    <section className="flex items-center gap-4.5 rounded-3xl border border-line bg-surface p-4.5">
      <div className="relative size-[118px] shrink-0">
        <svg width="118" height="118" viewBox="0 0 118 118" aria-hidden="true">
          <circle cx="59" cy="59" r={R} fill="none" stroke="#1f2938" strokeWidth="11" />
          <circle
            cx="59"
            cy="59"
            r={R}
            fill="none"
            stroke="#b8f35a"
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={`${Math.min(1, kcal / kcalTarget) * CIRC} ${CIRC}`}
            transform="rotate(-90 59 59)"
            className="transition-[stroke-dasharray] duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-2xl font-bold">{kcal.toLocaleString('en-US')}</span>
          <span className="text-[11px] text-muted">of {kcalTarget.toLocaleString('en-US')} kcal</span>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        {bars.map((b) => (
          <div key={b.label} className="flex flex-col gap-1">
            <div className="flex justify-between text-xs">
              <span className="text-ink-soft">{b.label}</span>
              <span>
                <b>{Math.round(b.value)}</b>
                <span className="text-muted"> / {b.target} g</span>
              </span>
            </div>
            <div className="h-[7px] overflow-hidden rounded-full bg-[#1f2938]">
              <div
                className={`h-full rounded-full ${b.color} transition-[width] duration-500`}
                style={{ width: `${Math.min(100, (b.value / b.target) * 100)}%` }}
              />
            </div>
          </div>
        ))}
        <div className="text-[11px] text-muted">
          {left >= 0 ? `${left.toLocaleString('en-US')} kcal left` : `${(-left).toLocaleString('en-US')} kcal over`}
          {alcoholKcal > 0 && ` · includes ${alcoholKcal} kcal of drinks`}
        </div>
      </div>
    </section>
  )
}
