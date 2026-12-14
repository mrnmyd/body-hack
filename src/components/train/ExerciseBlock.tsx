import { useState, type ReactNode } from 'react'
import type { LoggedSet, WorkoutLog } from '../../db/db.ts'
import {
  formatLoad,
  liveTargets,
  nextSwap,
  rpeLabel,
  setsFor,
  type Prefill,
  type ResolvedExercise,
} from '../../lib/training.ts'
import { getExercise } from '../../data/exercises.ts'
import { CheckButton } from '../CheckButton.tsx'
import { PainCheck } from './PainCheck.tsx'
import { SetRow } from './SetRow.tsx'
import { VideoSearchLink } from './VideoSearchLink.tsx'

export type ExerciseActions = {
  logSet: (rx: ResolvedExercise, setNo: number, weightKg: number, reps: number, asPlanned: boolean) => void
  updateSet: (rx: ResolvedExercise, setNo: number, weightKg: number, reps: number) => void
  undoSet: (rx: ResolvedExercise, setNo: number) => void
  completeAll: (rx: ResolvedExercise) => void
  undoAll: (rx: ResolvedExercise) => void
  reportPain: (rx: ResolvedExercise) => void
  clearPain: (rx: ResolvedExercise) => void
}

type Props = {
  rx: ResolvedExercise
  log: WorkoutLog
  prefill: Prefill
  done: boolean
  isCurrent: boolean
  actions: ExerciseActions
}

function prescriptionLine(rx: ResolvedExercise) {
  const reps = rx.repMin === rx.repMax ? `${rx.repMin}` : `${rx.repMin}–${rx.repMax}`
  const rest = rx.restSec >= 60 ? `${+(rx.restSec / 60).toFixed(1)} min` : `${rx.restSec} s`
  return [`${rx.sets} × ${reps}${rx.exercise.perSide ? ' each' : ''}`, rpeLabel(rx.rpe), `rest ${rest}`]
    .filter(Boolean)
    .join(' · ')
}

/** Key lifts are open, set by set. Everything else is one row with a single ✓, expandable for detail. */
export function ExerciseBlock({ rx, log, prefill, done, isCurrent, actions }: Props) {
  const [open, setOpen] = useState(false)
  const expanded = rx.key || open
  const logged = setsFor(log, rx.exercise.id)
  const targets = liveTargets(prefill.targets, logged)
  const skipped = log.skipped.includes(rx.slotId)
  const hurts = !!log.painChecks[rx.slotId]

  if (!expanded) {
    const kg = targets[0]?.weightKg
    return (
      <div
        className={`flex min-h-[60px] items-center gap-2.5 rounded-2xl border bg-surface py-1.5 pr-1.5 pl-3.5 ${done ? 'border-[#2f4a1e]' : 'border-line'}`}
      >
        <button type="button" onClick={() => setOpen(true)} className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
          <span className={`text-sm font-semibold ${done ? 'text-[#b9c4b0]' : 'text-ink'}`}>
            {rx.exercise.name}
            {rx.exercise.rehab && <span className="ml-1.5 text-[10px] font-semibold text-cyan">REHAB</span>}
          </span>
          <span className="text-xs text-muted">
            {skipped
              ? 'Skipped today (pain)'
              : `${prescriptionLine(rx).split(' · ')[0]}${kg !== undefined ? ` · ${formatLoad(kg, rx.exercise)}` : ''}`}
          </span>
        </button>
        <VideoSearchLink name={rx.exercise.name} />
        <CheckButton
          size="md"
          done={done}
          onClick={() => (done ? actions.undoAll(rx) : actions.completeAll(rx))}
          label={done ? `${rx.exercise.name} done, tap to undo` : `Mark ${rx.exercise.name} done as planned`}
        />
      </div>
    )
  }

  const nextSetNo = targets.find((t) => !logged.some((s) => s.setNo === t.setNo))?.setNo
  const lastBySet = (setNo: number): LoggedSet | undefined => prefill.last.find((s) => s.setNo === setNo)
  const swap = nextSwap(rx.slotId, rx.exercise.id)

  return (
    <section
      className={`overflow-hidden rounded-3xl border bg-surface ${isCurrent ? 'border-lime-line' : done ? 'border-[#2f4a1e]' : 'border-line'}`}
    >
      <div className="flex flex-col gap-2 p-4 pb-3">
        <div className="flex items-center gap-1.5">
          {rx.key && (
            <span className="rounded-md bg-lime px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-ground">KEY LIFT</span>
          )}
          {rx.exercise.rehab && (
            <span className="rounded-md border border-cyan-line px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-cyan">
              REHAB
            </span>
          )}
          {rx.exercise.sensitive && <span className="text-[10px] font-semibold text-amber">{rx.exercise.sensitive}-sensitive</span>}
          {!rx.key && (
            <button type="button" onClick={() => setOpen(false)} className="ml-auto h-8 px-2 text-xs text-muted">
              Collapse
            </button>
          )}
        </div>
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display text-lg leading-tight font-semibold">{rx.exercise.name}</h2>
          <VideoSearchLink name={rx.exercise.name} />
        </div>
        <div className="text-xs text-ink-soft">{prescriptionLine(rx)}</div>
        {rx.exercise.cues && <div className="text-xs leading-relaxed text-muted">{rx.exercise.cues.join(' · ')}</div>}

        {rx.swappedFrom && (
          <Note tone="amber">
            Swapped from {rx.swappedFrom.name} because it hurt. Your streak is safe.{' '}
            <button type="button" className="font-semibold underline" onClick={() => actions.clearPain(rx)}>
              Undo
            </button>
          </Note>
        )}
        {prefill.progression === 'up' && (
          <Note tone="cyan">
            <b className="text-cyan">Weight up.</b> Every set hit the top of the range last time, so today is pre-filled
            heavier.
          </Note>
        )}
        {prefill.progression === 'capped' && (
          <Note tone="cyan">
            <b className="text-cyan">At the cap.</b> {formatLoad(rx.exercise.maxLoadKg, rx.exercise)} is the hard limit
            for your back. Stay here and keep the form perfect.
          </Note>
        )}
        {prefill.last.length === 0 && !skipped && (
          <Note tone="cyan">First time: tap set 1 to enter your weight. The other sets follow it.</Note>
        )}
      </div>

      <div className="flex flex-col gap-2 px-4 pb-4">
        {skipped ? (
          <Note tone="amber">
            Skipped today because it hurt, and there's no swap left. Your streak is safe.{' '}
            <button type="button" className="font-semibold underline" onClick={() => actions.clearPain(rx)}>
              Undo
            </button>
          </Note>
        ) : (
          targets.map((t) => (
            <SetRow
              key={`${rx.exercise.id}-${t.setNo}`}
              exercise={rx.exercise}
              target={t}
              logged={logged.find((s) => s.setNo === t.setNo)}
              last={lastBySet(t.setNo)}
              isNext={isCurrent && t.setNo === nextSetNo}
              onLog={(kg, reps, asPlanned) => actions.logSet(rx, t.setNo, kg, reps, asPlanned)}
              onUpdate={(kg, reps) => actions.updateSet(rx, t.setNo, kg, reps)}
              onUndo={() => actions.undoSet(rx, t.setNo)}
            />
          ))
        )}
        {rx.exercise.sensitive && !skipped && (
          <>
            <PainCheck
              injury={rx.exercise.sensitive}
              hurts={hurts}
              onFine={() => hurts && actions.clearPain(rx)}
              onHurts={() => actions.reportPain(rx)}
            />
            {!hurts && (
              <span className="text-[11px] text-muted">
                Up to 3/10 is fine if it settles within 24 h.{' '}
                {swap ? `If it's sharper, you'll switch to ${getExercise(swap.to).name}.` : "If it's sharper, skip it today."}
              </span>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function Note({ tone, children }: { tone: 'cyan' | 'amber'; children: ReactNode }) {
  const cls =
    tone === 'cyan' ? 'border-cyan-line bg-cyan-deep text-[#bfeaf7]' : 'border-amber-line bg-amber-deep text-[#ffd79a]'
  return <div className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${cls}`}>{children}</div>
}
