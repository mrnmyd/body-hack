import { useState } from 'react'
import type { Exercise } from '../../data/exercises.ts'
import type { LoggedSet } from '../../db/db.ts'
import { formatKg, formatLoad, type SetTarget } from '../../lib/training.ts'
import { CheckButton } from '../CheckButton.tsx'

type Props = {
  exercise: Exercise
  target: SetTarget
  logged?: LoggedSet
  /** The previous session's set with the same number, for the "last time" hint. */
  last?: LoggedSet
  isNext: boolean
  onLog: (weightKg: number, reps: number, asPlanned: boolean) => void
  onUpdate: (weightKg: number, reps: number) => void
  onUndo: () => void
}

function parseKg(text: string): number | undefined {
  const n = Number(text.replace(',', '.'))
  return text.trim() !== '' && Number.isFinite(n) && n >= 0 && n < 1000 ? n : undefined
}

/**
 * One set: pre-filled numbers plus a ✓. Tap ✓ if it went as shown; tap the numbers to change them.
 * A set with no known weight yet (first time) opens the editor instead of logging.
 */
export function SetRow({ exercise, target, logged, last, isNext, onLog, onUpdate, onUndo }: Props) {
  const shownKg = logged?.weightKg ?? target.weightKg
  const shownReps = logged?.reps ?? target.reps
  const [editing, setEditing] = useState(false)
  const [kgText, setKgText] = useState('')
  const [reps, setReps] = useState(shownReps)
  const step = exercise.incrementKg
  const each = exercise.perSide ? ' each' : ''

  function openEditor() {
    setKgText(shownKg === undefined ? '' : formatKg(shownKg))
    setReps(shownReps)
    setEditing(true)
  }

  function nudgeKg(delta: number) {
    const base = parseKg(kgText) ?? shownKg ?? 0
    setKgText(formatKg(Math.max(0, Math.round((base + delta) * 100) / 100)))
  }

  function check() {
    if (logged) return onUndo()
    if (editing) {
      const kg = parseKg(kgText)
      if (kg === undefined) return
      setEditing(false)
      return onLog(kg, reps, kg === target.weightKg && reps === target.reps)
    }
    if (target.weightKg === undefined) return openEditor()
    onLog(target.weightKg, target.reps, true)
  }

  function save() {
    const kg = parseKg(kgText)
    if (kg === undefined) return
    onUpdate(kg, reps)
    setEditing(false)
  }

  const sub = logged
    ? logged.asPlanned
      ? 'logged as planned'
      : 'logged · edited'
    : target.weightKg === undefined
      ? 'first time: tap to set the weight'
      : last
        ? `last time ${formatLoad(last.weightKg, exercise)} × ${last.reps}`
        : 'pre-filled'

  const highlight = isNext && !logged
  return (
    <div
      className={`flex flex-col gap-2 rounded-2xl border p-2 pl-2.5 ${highlight ? 'border-lime-line bg-[#16202e]' : 'border-line bg-surface'}`}
    >
      <div className="flex items-center gap-2.5">
        <span className="flex size-[30px] shrink-0 items-center justify-center rounded-[9px] bg-surface-2 text-[13px] font-bold text-ink-soft">
          {target.setNo}
        </span>
        <button
          type="button"
          onClick={() => (editing ? setEditing(false) : openEditor())}
          aria-label={`${exercise.name} set ${target.setNo}: ${formatLoad(shownKg, exercise)} for ${shownReps} reps${each}. Tap to change`}
          aria-expanded={editing}
          className="flex min-h-12 min-w-0 flex-1 flex-col justify-center text-left"
        >
          <span className={`font-display text-[19px] font-bold ${logged || isNext ? 'text-ink' : 'text-muted'}`}>
            {formatLoad(shownKg, exercise)} × {shownReps}
            {each && <span className="text-sm font-medium text-muted">{each}</span>}
          </span>
          <span className="text-[11px] text-muted">{sub}</span>
        </button>
        <CheckButton
          done={!!logged}
          next={highlight}
          onClick={check}
          label={logged ? `${exercise.name} set ${target.setNo} done, tap to undo` : `Log ${exercise.name} set ${target.setNo}`}
        />
      </div>

      {editing && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center justify-between gap-1 rounded-xl bg-[#0e141d] p-1">
              <StepButton label="Less weight" onClick={() => nudgeKg(-step)}>
                −
              </StepButton>
              <span className="flex min-w-0 flex-1 items-baseline justify-center gap-0.5">
                <input
                  aria-label={exercise.loadType === 'assist' ? 'Assistance in kg' : 'Weight in kg'}
                  inputMode="decimal"
                  value={kgText}
                  onChange={(e) => setKgText(e.target.value)}
                  placeholder="0"
                  className="w-12 bg-transparent text-center font-display text-lg font-bold outline-none placeholder:text-muted"
                />
                <span className="text-[11px] text-muted" aria-hidden="true">
                  {exercise.loadType === 'assist' ? 'assist' : 'kg'}
                </span>
              </span>
              <StepButton label="More weight" onClick={() => nudgeKg(step)}>
                +
              </StepButton>
            </div>
            <div className="flex items-center justify-between gap-1 rounded-xl bg-[#0e141d] p-1">
              <StepButton label="Fewer reps" onClick={() => setReps((r) => Math.max(1, r - 1))}>
                −
              </StepButton>
              <span className="text-center">
                <b className="font-display text-lg">{reps}</b>
                <span className="text-[11px] text-muted"> reps</span>
              </span>
              <StepButton label="More reps" onClick={() => setReps((r) => r + 1)}>
                +
              </StepButton>
            </div>
          </div>
          {logged ? (
            <button type="button" onClick={save} className="h-11 rounded-xl bg-surface-2 text-sm font-semibold text-lime">
              Save changes
            </button>
          ) : (
            <span className="px-1 text-[11px] text-muted">Tap ✓ to log these numbers.</span>
          )}
        </div>
      )}
    </div>
  )
}

function StepButton({ label, onClick, children }: { label: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="size-11 shrink-0 rounded-[10px] bg-surface-2 text-xl active:bg-line-strong"
    >
      {children}
    </button>
  )
}
