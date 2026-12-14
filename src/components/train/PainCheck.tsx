import type { Injury } from '../../data/exercises.ts'

const QUESTION: Record<Injury, { ask: string; hurts: string }> = {
  shoulder: { ask: 'Right shoulder?', hurts: 'Hurts 4+' },
  back: { ask: 'Lower back?', hurts: 'Aching' },
}

type Props = { injury: Injury; hurts: boolean; onFine: () => void; onHurts: () => void }

/** One-tap pain check. "Fine" is the default, so nothing needs tapping on a good day. */
export function PainCheck({ injury, hurts, onFine, onHurts }: Props) {
  const q = QUESTION[injury]
  const chip = (active: boolean, tone: 'lime' | 'amber') =>
    `h-11 rounded-xl border px-3.5 text-[13px] font-semibold ${
      active
        ? tone === 'lime'
          ? 'border-lime-line bg-lime-deep text-lime'
          : 'border-amber-line bg-amber-deep text-amber'
        : 'border-line-strong bg-transparent text-ink-soft'
    }`
  return (
    <div className="flex items-center gap-2 border-t border-line pt-2.5">
      <span className="flex-1 text-[13px] font-semibold">{q.ask}</span>
      <button type="button" aria-pressed={!hurts} onClick={onFine} className={chip(!hurts, 'lime')}>
        Fine
      </button>
      <button type="button" aria-pressed={hurts} onClick={onHurts} className={chip(hurts, 'amber')}>
        {q.hurts}
      </button>
    </div>
  )
}
