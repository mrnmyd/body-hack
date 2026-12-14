import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { ScreenHeader } from '../components/ScreenHeader.tsx'
import { PROFILE } from '../data/profile.ts'
import { db } from '../db/db.ts'
import { navyBodyFatMale } from '../lib/bodyFat.ts'
import { toISODate } from '../lib/dates.ts'
import { useNow } from '../lib/useNow.ts'
import { dayNumber, phaseFor, SESSION_NAMES, sessionFor, weekNumber } from '../lib/schedule.ts'

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

const PHASE_NOTES = {
  'ramp-up-1': 'Ramp-up week 1: 2 sets per exercise, max RPE 7, 10 min cardio. Find your working weights.',
  'ramp-up-2': 'Ramp-up week 2: full sets, max RPE 8, 15 min cardio.',
  normal: 'Full plan as written, 15–20 min cardio.',
} as const

export function TodayScreen() {
  const now = useNow()
  const today = toISODate(now)
  const day = dayNumber(today)
  const session = sessionFor(today)
  const phase = phaseFor(today)
  const startBodyFat = navyBodyFatMale(PROFILE.heightCm, PROFILE.start.waistIn, PROFILE.start.neckIn)
  const dateLabel = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader
        eyebrow={day >= 1 ? `${dateLabel} · Day ${day} · Week ${weekNumber(today)}` : `${dateLabel} · starts Mon 14 Dec`}
        title={`${greeting(now.getHours())}, ${PROFILE.name}`}
      />

      <section className="rounded-3xl border border-line bg-surface p-5">
        <div className="text-[11px] font-semibold tracking-widest text-lime">TODAY'S SESSION</div>
        <div className="mt-1 font-display text-xl font-semibold">{SESSION_NAMES[session]}</div>
        {session !== 'rest' && <p className="mt-2 text-sm leading-relaxed text-ink-soft">{PHASE_NOTES[phase.kind]}</p>}
      </section>

      <WeighInCard date={today} />

      <section className="rounded-3xl border border-line bg-surface p-5">
        <div className="text-[13px] text-muted">Starting body fat (US Navy)</div>
        <div className="mt-1 font-display text-3xl font-bold">{startBodyFat.toFixed(1)}%</div>
        <div className="mt-1 text-xs text-muted">Goal {PROFILE.goal.bodyFatPct}% · target weight {PROFILE.goal.weightKg.min}–{PROFILE.goal.weightKg.max} kg</div>
      </section>
    </div>
  )
}

function WeighInCard({ date }: { date: string }) {
  const log = useLiveQuery(() => db.dailyLogs.get(date), [date])
  const [value, setValue] = useState('')

  async function save(e: FormEvent) {
    e.preventDefault()
    const weightKg = Number(value)
    if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 250) return
    await db.dailyLogs.put({ ...log, date, weightKg })
    setValue('')
  }

  return (
    <section className="rounded-3xl border border-line bg-surface p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold">Morning weigh-in</h2>
        {log?.weightKg !== undefined && <span className="text-sm font-semibold text-lime">✓ {log.weightKg} kg</span>}
      </div>
      <form onSubmit={save} className="mt-3 flex gap-2">
        <label htmlFor="weight" className="sr-only">
          Weight in kg
        </label>
        <input
          id="weight"
          inputMode="decimal"
          placeholder={log?.weightKg !== undefined ? 'Update weight (kg)' : 'Weight (kg), fasted'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-12 min-w-0 flex-1 rounded-2xl border border-line-strong bg-surface-2 px-4 text-base outline-none placeholder:text-muted focus:border-lime"
        />
        <button type="submit" className="h-12 rounded-2xl bg-lime px-5 font-bold text-ground">
          Save
        </button>
      </form>
    </section>
  )
}
