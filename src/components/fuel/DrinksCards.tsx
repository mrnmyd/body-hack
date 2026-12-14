import { DIET_TARGETS } from '../../data/profile.ts'
import type { Alcohol } from '../../db/db.ts'
import { alcoholKcal } from '../../lib/nutrition.ts'

const stepBtn = 'size-11 shrink-0 rounded-xl border border-line-strong bg-surface-2 text-lg'

export function WaterCard({ waterL, onAdd }: { waterL: number; onAdd: (litres: number) => void }) {
  const target = (DIET_TARGETS.waterL.min + DIET_TARGETS.waterL.max) / 2
  return (
    <section className="flex items-center gap-3.5 rounded-[20px] border border-line bg-surface p-3.5">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#56d4f5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />
      </svg>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-semibold">
          Water <span className="text-cyan">{waterL.toFixed(2).replace(/0$/, '')} L</span>
          <span className="text-xs font-normal text-muted"> / {DIET_TARGETS.waterL.min}–{DIET_TARGETS.waterL.max} L</span>
        </div>
        <div className="mt-1.5 h-[7px] overflow-hidden rounded-full bg-[#1f2938]">
          <div className="h-full rounded-full bg-cyan transition-[width]" style={{ width: `${Math.min(100, (waterL / target) * 100)}%` }} />
        </div>
      </div>
      <button type="button" aria-label="Remove 250 ml" onClick={() => onAdd(-0.25)} className={stepBtn}>
        −
      </button>
      <button
        type="button"
        onClick={() => onAdd(0.25)}
        className="h-11 rounded-xl border border-cyan-line bg-cyan-deep px-3 text-[13px] font-bold text-[#bfeaf7]"
      >
        +250 ml
      </button>
    </section>
  )
}

type AlcoholProps = {
  alcohol?: Alcohol
  /** Other alcohol nights this week (the limit is one). */
  otherNights: string[]
  /** Applied to the stored value, so rapid taps never use stale numbers. */
  onChange: (change: (alcohol: Alcohol | undefined) => Alcohol | undefined) => void
}

/** Alcohol night: a planned exception with its own rules, not a failure. */
export function AlcoholCard({ alcohol, otherNights, onChange }: AlcoholProps) {
  if (!alcohol) {
    return (
      <button
        type="button"
        onClick={() => onChange(() => ({ pegs: 0, beers: 0 }))}
        className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-[13px] font-semibold"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#c3ccd9" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M8 3h8l-1 7a3 3 0 0 1-6 0zM12 13v7M8 21h8" />
        </svg>
        Alcohol night
      </button>
    )
  }
  const counter = (label: string, key: keyof Alcohol, kcal: number) => (
    <div className="flex items-center gap-2">
      <span className="min-w-0 flex-1 text-[13px]">
        {label} <span className="text-muted">· {kcal} kcal each</span>
      </span>
      <button type="button" aria-label={`One less ${label}`} className={stepBtn} onClick={() => onChange((a) => a && { ...a, [key]: Math.max(0, a[key] - 1) })}>
        −
      </button>
      <span className="w-6 text-center font-display text-lg font-bold">{alcohol[key]}</span>
      <button type="button" aria-label={`One more ${label}`} className={stepBtn} onClick={() => onChange((a) => a && { ...a, [key]: a[key] + 1 })}>
        +
      </button>
    </div>
  )
  const drinks = alcohol.pegs + alcohol.beers
  return (
    <section className="flex flex-col gap-2.5 rounded-[20px] border border-amber-line bg-surface p-3.5">
      <div className="flex items-center justify-between">
        <div className="text-[15px] font-semibold">Alcohol night</div>
        <button type="button" onClick={() => onChange(() => undefined)} className="h-9 px-2 text-xs text-muted">
          Not tonight
        </button>
      </div>
      {counter('Pegs (30 ml)', 'pegs', 100)}
      {counter('Beers', 'beers', 150)}
      <p className="text-xs leading-relaxed text-[#ffd79a]">
        {alcoholKcal(alcohol)} kcal so far. Meal 3 drops the rice and dal tonight; keep the protein. Zero-calorie mixers
        or soda, 2–3 drinks max, no fried snacks.
      </p>
      {drinks > 3 && <p className="text-xs font-semibold text-amber">That's past the 2–3 drink limit.</p>}
      {otherNights.length > 0 && (
        <p className="text-xs font-semibold text-amber">
          Second alcohol night this week. The cut allows one at most.
        </p>
      )}
    </section>
  )
}
