import { useMemo, useState } from 'react'
import { ScreenHeader } from '../components/ScreenHeader.tsx'
import { CheckButton } from '../components/CheckButton.tsx'
import { ExerciseBlock, type ExerciseActions } from '../components/train/ExerciseBlock.tsx'
import { CARDIO_NAME, PLAN_SESSIONS, type PlanSession } from '../data/sessions.ts'
import { useEarlyDeloads } from '../db/useEarlyDeloads.ts'
import { usePlanDays } from '../db/usePlanDays.ts'
import { useWorkout } from '../db/useWorkout.ts'
import { shortDate } from '../lib/dates.ts'
import { liftTrends } from '../lib/stats.ts'
import { startRest } from '../lib/restTimer.ts'
import { phaseFor, sessionFor, SESSION_NAMES, weekNumber, WEEKLY_SPLIT, type Phase } from '../lib/schedule.ts'
import {
  clearPain,
  completeExercise,
  finishSession,
  formatLoad,
  isExerciseDone,
  lastPerformance,
  liveTargets,
  prefill,
  reportPain,
  resolveSession,
  setsFor,
  type Prefill,
} from '../lib/training.ts'
import { useToday } from '../lib/useToday.ts'
import { XP } from '../lib/quests.ts'

const DELOAD_RULES = 'Half the sets, RPE 6 max, cardio as normal. Same weights, about 2 reps short of last time; no weight goes up this week.'

function phaseBanner(phase: Phase): string | null {
  switch (phase.kind) {
    case 'ramp-up-1':
      return phase.setsOverride
        ? 'Ramp-up week 1: 2 sets each, max RPE 7. Find your working weights; nothing here is a test.'
        : 'Ramp-up week 1: full sets, max RPE 7. Find your working weights; nothing here is a test.'
    case 'ramp-up-2':
      return 'Ramp-up week 2: full sets, max RPE 8.'
    case 'deload':
      return phase.dietBreak
        ? `Deload and diet-break week. ${DELOAD_RULES} Eat the extra food on Fuel: recovery is the point.`
        : `Deload until Sunday, started early because strength fell. ${DELOAD_RULES}`
    case 'normal':
      return null
  }
}

export function TrainScreen() {
  const { today } = useToday()
  const sessionId = sessionFor(today)
  const dayLabel = new Date(`${today}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })

  if (sessionId === 'rest') {
    const tomorrow = WEEKLY_SPLIT[0]
    return (
      <div className="flex flex-col gap-4">
        <ScreenHeader eyebrow={`${dayLabel} · Week ${weekNumber(today)}`} title="Rest day" />
        <section className="rounded-3xl border border-line bg-surface p-5">
          <div className="font-display text-lg font-semibold">Recover and walk</div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
            8–10k steps outdoors. Sunday is also check-in day: waist, neck and, every 2 weeks, photos.
          </p>
          <p className="mt-3 text-xs text-muted">Tomorrow: {SESSION_NAMES[tomorrow]}</p>
        </section>
      </div>
    )
  }
  return <Workout key={today} date={today} sessionId={sessionId} />
}

function Workout({ date, sessionId }: { date: string; sessionId: PlanSession['id'] }) {
  const { deloads, start: startDeload, cancel: cancelDeload } = useEarlyDeloads()
  const days = usePlanDays(date)
  const earlyDeloads = useMemo(() => deloads ?? [], [deloads])
  const phase = useMemo(() => phaseFor(date, { earlyDeloads }), [date, earlyDeloads])
  const plan = PLAN_SESSIONS[sessionId]
  const { log, history, loading, update } = useWorkout(date, sessionId)
  const [confirming, setConfirming] = useState(false)
  const [cardioMin, setCardioMin] = useState(phase.cardioMin)

  const exercises = useMemo(() => resolveSession(sessionId, phase, log.swaps), [sessionId, phase, log.swaps])
  const prefills = useMemo(() => {
    const map: Record<string, Prefill> = {}
    // Deload sessions are lighter on purpose: pre-fills and progression skip them.
    const normal = history.filter((h) => phaseFor(h.date, { earlyDeloads }).kind !== 'deload')
    for (const rx of exercises) map[rx.slotId] = prefill(rx, lastPerformance(normal, rx.exercise.id), phase)
    return map
  }, [exercises, history, phase, earlyDeloads])
  const falling = useMemo(() => (days ? liftTrends(days).filter((l) => l.falling) : []), [days])

  const doneFlags = exercises.map((rx) => isExerciseDone(log, rx))
  const doneCount = doneFlags.filter(Boolean).length
  const currentIdx = doneFlags.findIndex((d) => !d)
  const remaining = exercises.length - doneCount + (log.prepDone ? 0 : 1) + (log.cardioMin === undefined ? 1 : 0)

  /** Label for the rest timer: what comes after this set. */
  function nextLabel(slotIdx: number, setNo: number): string {
    const rx = exercises[slotIdx]
    if (setNo < rx.sets) {
      const t = liveTargets(prefills[rx.slotId].targets, setsFor(log, rx.exercise.id))[setNo]
      return `set ${setNo + 1} · ${formatLoad(t?.weightKg, rx.exercise)} × ${t?.reps}`
    }
    const following = exercises.slice(slotIdx + 1).find((_, i) => !doneFlags[slotIdx + 1 + i])
    return following ? following.exercise.name : CARDIO_NAME.toLowerCase()
  }

  const actions: ExerciseActions = {
    logSet: (rx, setNo, weightKg, reps, asPlanned) => {
      const idx = exercises.indexOf(rx)
      void update((l) => ({
        ...l,
        sets: [...l.sets.filter((s) => !(s.exerciseId === rx.exercise.id && s.setNo === setNo)), { exerciseId: rx.exercise.id, setNo, weightKg, reps, asPlanned }],
      }))
      startRest(rx.restSec, nextLabel(idx, setNo))
    },
    updateSet: (rx, setNo, weightKg, reps) =>
      void update((l) => ({
        ...l,
        sets: l.sets.map((s) => (s.exerciseId === rx.exercise.id && s.setNo === setNo ? { ...s, weightKg, reps, asPlanned: false } : s)),
      })),
    undoSet: (rx, setNo) =>
      void update((l) => ({ ...l, sets: l.sets.filter((s) => !(s.exerciseId === rx.exercise.id && s.setNo === setNo)) })),
    completeAll: (rx) => void update((l) => completeExercise(l, rx, prefills[rx.slotId].targets)),
    undoAll: (rx) =>
      void update((l) => ({
        ...l,
        sets: l.sets.filter((s) => s.exerciseId !== rx.exercise.id),
        ticked: l.ticked.filter((id) => id !== rx.exercise.id),
      })),
    reportPain: (rx) => void update((l) => reportPain(l, rx)),
    clearPain: (rx) => void update((l) => clearPain(l, rx.slotId)),
  }

  async function finish() {
    const targets = Object.fromEntries(exercises.map((rx) => [rx.slotId, prefills[rx.slotId].targets]))
    await update((l) => finishSession(l, exercises, targets, cardioMin))
    setConfirming(false)
  }

  if (loading || deloads === undefined) return null

  return (
    <div className="flex flex-col gap-3.5">
      <ScreenHeader
        eyebrow={`Week ${weekNumber(date)} · ${plan.focus}`}
        title={plan.name}
        aside={
          <div className="text-right">
            <div className="font-display text-xl font-bold text-cyan">
              {doneCount}/{exercises.length}
            </div>
            <div className="text-[11px] text-muted">exercises</div>
          </div>
        }
      />

      <div className="grid grid-cols-3 gap-1.5">
        <StagePill done={log.prepDone} label={log.prepDone ? '✓ Prep' : 'Prep'} />
        <StagePill done={doneCount === exercises.length} active={log.prepDone && doneCount < exercises.length} label={`Lifting ${doneCount}/${exercises.length}`} />
        <StagePill done={log.cardioMin !== undefined} label={`Cardio ${log.cardioMin ?? cardioMin} min`} />
      </div>

      {phaseBanner(phase) && (
        <div className="flex flex-col gap-1.5 rounded-2xl border border-cyan-line bg-cyan-deep px-3.5 py-2.5 text-xs leading-relaxed text-[#bfeaf7]">
          {phaseBanner(phase)}
          {phase.earlyFrom && (
            <button type="button" onClick={() => void cancelDeload(phase.earlyFrom!)} className="self-start font-semibold text-cyan">
              Started {shortDate(phase.earlyFrom)} by mistake? Cancel the deload
            </button>
          )}
        </div>
      )}

      {phase.kind === 'normal' && falling.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border border-amber-line bg-amber-deep p-3.5 text-[13px]" aria-label="Deload suggestion">
          <span className="text-ink">
            <b>{falling.map((l) => l.name).join(', ')}</b> fell two sessions in a row. The plan's answer is a deload until Sunday: half sets, RPE 6 max.
          </span>
          <button type="button" onClick={() => void startDeload(date)} className="min-h-11 rounded-xl bg-amber font-bold text-ground">
            Deload this week
          </button>
        </section>
      )}

      {log.completed && (
        <section className="flex flex-col items-center gap-1 rounded-3xl border border-lime-line bg-gradient-to-b from-lime-deep to-surface p-5 text-center">
          <div className="font-display text-xl font-bold">{plan.name} complete</div>
          <div className="text-sm text-[#dce7cf]">+{XP.train} XP</div>
          <div className="text-xs text-muted">You can still fix any set below.</div>
        </section>
      )}

      <section className={`flex items-start gap-3 rounded-2xl border bg-surface p-3.5 ${log.prepDone ? 'border-[#2f4a1e]' : 'border-line'}`}>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">Warm-up and prep</div>
          {log.prepDone ? (
            <div className="text-xs text-muted">Done</div>
          ) : (
            <ul className="mt-1 flex flex-col gap-0.5 text-xs text-ink-soft">
              <li>5 min easy cycle or walk</li>
              {plan.prep.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
        <CheckButton
          size="md"
          done={log.prepDone}
          next={!log.prepDone}
          label={log.prepDone ? 'Prep done, tap to undo' : 'Mark prep done'}
          onClick={() => void update((l) => ({ ...l, prepDone: !l.prepDone }))}
        />
      </section>

      {exercises.map((rx, i) => (
        <ExerciseBlock
          key={rx.slotId}
          rx={rx}
          log={log}
          prefill={prefills[rx.slotId]}
          done={doneFlags[i]}
          isCurrent={i === currentIdx}
          actions={actions}
        />
      ))}

      <section className={`flex items-center gap-3 rounded-2xl border bg-surface p-3.5 ${log.cardioMin !== undefined ? 'border-[#2f4a1e]' : 'border-line'}`}>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{CARDIO_NAME}</div>
          <div className="text-xs text-muted">10–12% incline · 5–5.5 km/h · a pace you could talk at</div>
        </div>
        {log.cardioMin === undefined && (
          <div className="flex items-center gap-1">
            <button type="button" aria-label="5 minutes less" onClick={() => setCardioMin((m) => Math.max(5, m - 5))} className="size-9 rounded-lg bg-surface-2">
              −
            </button>
            <span className="w-12 text-center text-sm font-semibold">{cardioMin} min</span>
            <button type="button" aria-label="5 minutes more" onClick={() => setCardioMin((m) => m + 5)} className="size-9 rounded-lg bg-surface-2">
              +
            </button>
          </div>
        )}
        <CheckButton
          size="md"
          done={log.cardioMin !== undefined}
          label={log.cardioMin !== undefined ? `Cardio ${log.cardioMin} min done, tap to undo` : `Log ${cardioMin} min of cardio`}
          onClick={() => void update((l) => ({ ...l, cardioMin: l.cardioMin === undefined ? cardioMin : undefined }))}
        />
      </section>

      {!log.completed &&
        (confirming ? (
          <section className="flex flex-col gap-2.5 rounded-2xl border border-lime bg-surface p-4">
            <div className="font-display text-[17px] font-semibold">Did the rest go as planned?</div>
            <div className="text-[13px] leading-relaxed text-ink-soft">
              {remaining} unticked {remaining === 1 ? 'item' : 'items'} will be logged at the pre-filled numbers. Exercises
              without a weight yet just get ticked.
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => void finish()} className="min-h-[50px] flex-1 rounded-[14px] bg-lime font-bold text-ground">
                Yes, log it all
              </button>
              <button type="button" onClick={() => setConfirming(false)} className="min-h-[50px] rounded-[14px] border border-line-strong px-4 font-semibold">
                Fix one first
              </button>
            </div>
          </section>
        ) : (
          <button
            type="button"
            onClick={() => (remaining === 0 ? void finish() : setConfirming(true))}
            className={`min-h-[54px] rounded-2xl text-[15px] font-bold ${remaining === 0 ? 'bg-lime text-ground' : 'border border-line-strong bg-surface-2'}`}
          >
            Finish session · +{XP.train} XP
          </button>
        ))}
    </div>
  )
}

function StagePill({ label, done, active = false }: { label: string; done: boolean; active?: boolean }) {
  const cls = done
    ? 'border-lime-line bg-lime-deep text-lime font-semibold'
    : active
      ? 'border-lime bg-lime text-ground font-bold'
      : 'border-line bg-surface text-muted'
  return <div className={`flex h-9 items-center justify-center rounded-xl border text-xs ${cls}`}>{label}</div>
}
