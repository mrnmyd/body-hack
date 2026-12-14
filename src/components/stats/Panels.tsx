import { useState } from 'react'
import { PROFILE } from '../../data/profile.ts'
import { shortDate, type ISODate } from '../../lib/dates.ts'
import type { AdherenceDay, Coach, GroupSets, LiftTrend, Maintenance, Totals } from '../../lib/stats.ts'

const card = 'flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4'

const COACH_TONE = {
  early: { label: 'Too early', className: 'text-cyan', icon: 'M12 7v5l3 2' },
  break: { label: 'Diet break', className: 'text-cyan', icon: 'M9 9v6M15 9v6' },
  'on-track': { label: 'On track', className: 'text-lime', icon: 'M8 12.5l3 3 5-6' },
  cut: { label: 'Adjust: cut', className: 'text-amber', icon: 'M12 8v5M12 16h.01' },
  add: { label: 'Adjust: add', className: 'text-amber', icon: 'M12 8v5M12 16h.01' },
} as const

export function CoachCard({ coach }: { coach: Coach }) {
  const tone = COACH_TONE[coach.status]
  return (
    <section className={`${card} border-cyan-line bg-gradient-to-br from-cyan-deep to-surface to-70%`} aria-label="Coach">
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-semibold tracking-widest text-cyan">COACH</span>
        <span className={`ml-auto flex items-center gap-1 text-xs font-semibold ${tone.className}`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d={tone.icon} />
          </svg>
          {tone.label}
        </span>
      </div>
      <p className="text-[15px] leading-snug">{coach.headline}</p>
      {coach.notes.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 pl-4 text-[13px] text-ink-soft">
          {coach.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <p className="text-[11px] text-muted">Advice only: the Fuel targets stay as planned until you change the plan.</p>
    </section>
  )
}

type BodyProps = { bodyFat: number; startBodyFat: number; bia?: number; waistIn?: number; measuredOn?: ISODate }

export function BodyTiles({ bodyFat, startBodyFat, bia, waistIn, measuredOn }: BodyProps) {
  const tile = 'flex flex-col gap-1 rounded-[20px] border border-line bg-surface p-3.5'
  const waist = waistIn ?? PROFILE.start.waistIn
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <div className={tile}>
        <span className="text-xs text-muted">Body fat (Navy)</span>
        <span className="font-display text-2xl font-bold">{bodyFat.toFixed(1)}%</span>
        <span className="text-[11px] text-muted">
          from {startBodyFat.toFixed(1)}%{bia !== undefined ? ` · scale says ${bia}%` : ''}
        </span>
      </div>
      <div className={tile}>
        <span className="text-xs text-muted">Waist at navel</span>
        <span className="font-display text-2xl font-bold">{Math.round(waist * 100) / 100} in</span>
        <span className="text-[11px] text-muted">
          from {PROFILE.start.waistIn} · goal {PROFILE.goal.waistIn.min}–{PROFILE.goal.waistIn.max}
        </span>
      </div>
      <p className="col-span-2 -mt-1 text-[11px] text-muted">
        {measuredOn ? `From the ${shortDate(measuredOn)} check-in.` : 'From the starting measurements until the first Sunday check-in.'}
      </p>
    </div>
  )
}

const CONFIDENCE = { low: 1, medium: 2, high: 3 } as const

export function MaintenanceCard({ maintenance }: { maintenance?: Maintenance }) {
  return (
    <section className={card} aria-label="Learned maintenance">
      <span className="text-xs text-muted">Your real maintenance (learned)</span>
      {maintenance ? (
        <>
          <div className="flex items-end justify-between gap-3">
            <span className="font-display text-2xl font-bold">≈ {maintenance.kcal.toLocaleString('en-US')} kcal</span>
            <span className="flex flex-col items-end gap-1">
              <span className="flex gap-1" aria-hidden="true">
                {[1, 2, 3].map((i) => (
                  <span key={i} className={`h-1.5 w-5 rounded-full ${i <= CONFIDENCE[maintenance.confidence] ? 'bg-cyan' : 'bg-cyan-line'}`} />
                ))}
              </span>
              <span className="text-[11px] text-muted">{maintenance.confidence} confidence</span>
            </span>
          </div>
          <span className="text-[11px] text-muted">
            From {maintenance.days} fully logged days and the weight trend · the plan guessed 2,600–2,700
          </span>
        </>
      ) : (
        <span className="text-[13px] text-ink-soft">
          Needs 10 days with all three meals logged after week 1, plus a week of weigh-ins. Until then the plan's guess is 2,600–2,700 kcal.
        </span>
      )}
    </section>
  )
}

function Sparkline({ points }: { points: { value: number }[] }) {
  const w = 56
  const h = 22
  if (points.length < 2) return <svg width={w} height={h} aria-hidden="true" />
  const vs = points.map((p) => p.value)
  const min = Math.min(...vs)
  const max = Math.max(...vs)
  const y = (v: number) => (max === min ? h / 2 : 3 + ((max - v) / (max - min)) * (h - 6))
  const x = (i: number) => 3 + (i / (points.length - 1)) * (w - 6)
  const d = vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  return (
    <svg width={w} height={h} aria-hidden="true">
      <path d={d} fill="none" stroke="var(--color-muted)" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx={x(vs.length - 1)} cy={y(vs.at(-1)!)} r="2.5" fill="var(--color-lime)" />
    </svg>
  )
}

const SHOWN_LIFTS = 4

export function StrengthList({ lifts }: { lifts: LiftTrend[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? lifts : lifts.slice(0, SHOWN_LIFTS)
  return (
    <section className={card} aria-label="Strength">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold">Strength</h2>
        <span className="text-xs text-muted">estimated 1-rep max</span>
      </div>
      {lifts.length === 0 ? (
        <p className="text-[13px] text-muted">Log a key lift on Train and its trend shows up here.</p>
      ) : (
        <ul className="flex flex-col">
          {shown.map((l) => {
            const first = l.points[0].value
            const last = l.points.at(-1)!.value
            const delta = last - first
            return (
              <li key={l.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm leading-snug">{l.name}</span>
                  <span className={`text-[11px] ${l.falling ? 'text-amber' : 'text-muted'}`}>
                    {l.falling
                      ? 'Down two sessions in a row'
                      : l.points.length > 1
                        ? `${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)} kg since ${shortDate(l.points[0].date)}`
                        : 'First session logged'}
                  </span>
                </span>
                <Sparkline points={l.points} />
                <span className="w-[72px] shrink-0 text-right text-sm font-semibold">{l.label}</span>
              </li>
            )
          })}
        </ul>
      )}
      {lifts.length > SHOWN_LIFTS && (
        <button type="button" onClick={() => setAll((a) => !a)} className="self-center text-[13px] font-semibold text-cyan">
          {all ? 'Show fewer' : `Show all ${lifts.length} lifts`}
        </button>
      )}
      <p className="text-[11px] text-muted">In a deficit, holding strength is a win. Two sessions of decline in a row is the deload signal.</p>
    </section>
  )
}

export function HardSetsBars({ groups, title, finished }: { groups: GroupSets[]; title: string; finished: boolean }) {
  const max = Math.max(1, ...groups.map((g) => Math.max(g.done, g.planned)))
  return (
    <section className={card} aria-label="Hard sets per muscle group">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold">Hard sets</h2>
        <span className="text-xs text-muted">{title}</span>
      </div>
      <ul className="flex flex-col gap-2">
        {groups
          .filter((g) => g.planned > 0)
          .map((g) => {
            const low = finished && g.done < g.planned
            return (
              <li key={g.group} className="grid grid-cols-[96px_1fr_auto] items-center gap-2.5 text-[13px]">
                <span className="text-ink-soft">{g.group}</span>
                <span className="relative h-3 rounded-r bg-surface-2" aria-hidden="true">
                  <span className="absolute inset-y-0 left-0 rounded-r bg-chart-trend" style={{ width: `${(g.done / max) * 100}%` }} />
                  <span className="absolute -inset-y-1 w-0.5 rounded bg-ink-soft" style={{ left: `calc(${(g.planned / max) * 100}% - 1px)` }} />
                </span>
                <span className="w-16 text-right tabular-nums">
                  <b className="text-ink">{g.done}</b>
                  <span className="text-muted"> / {g.planned}</span>
                  {low && <span className="block text-[10px] text-amber">below plan</span>}
                </span>
              </li>
            )
          })}
      </ul>
      <p className="flex items-center gap-1.5 text-[11px] text-muted">
        <span className="inline-block h-3 w-0.5 rounded bg-ink-soft" aria-hidden="true" /> planned sets · counted on each exercise's main muscles
      </p>
    </section>
  )
}

const HEAT = ['bg-surface-2', 'bg-heat-1', 'bg-heat-2', 'bg-heat-3', 'bg-heat-4'] as const
const HEAT_LABEL = ['nothing logged', 'some quests', 'half or more', 'day kept', 'every quest'] as const
const DAY_NAMES = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

type HeatProps = { weeks: { start: ISODate; days: (AdherenceDay | null)[] }[]; totals: Totals }

export function AdherenceHeatmap({ weeks, totals }: HeatProps) {
  const [picked, setPicked] = useState<AdherenceDay | null>(null)
  return (
    <section className={card} aria-label="Adherence">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold">Adherence</h2>
        <span className="text-xs text-muted">quests done per day</span>
      </div>
      <div className="grid grid-cols-[52px_repeat(7,1fr)] gap-1.5 text-[10px] text-muted">
        <span />
        {DAY_NAMES.map((d, i) => (
          <span key={i} className="text-center">
            {d}
          </span>
        ))}
        {weeks.map((w) => (
          <div key={w.start} className="contents">
            <span className="self-center">{shortDate(w.start)}</span>
            {w.days.map((d, i) =>
              d ? (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setPicked((p) => (p?.date === d.date ? null : d))}
                  aria-label={`${shortDate(d.date)}: ${d.done} of ${d.total} quests, ${HEAT_LABEL[d.level]}`}
                  className={`aspect-square rounded-md ${HEAT[d.level]} ${picked?.date === d.date ? 'ring-2 ring-cyan' : ''}`}
                />
              ) : (
                <span key={i} className="aspect-square rounded-md border border-line" />
              ),
            )}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1.5 text-[10px] text-muted" aria-hidden="true">
        <span>none</span>
        {HEAT.map((c) => (
          <span key={c} className={`size-3 rounded-sm ${c}`} />
        ))}
        <span>every quest</span>
      </div>
      {picked && (
        <p role="status" className="text-[13px] text-ink-soft">
          {shortDate(picked.date)}: {picked.done} of {picked.total} quests, {HEAT_LABEL[picked.level]}.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2.5 border-t border-line pt-3 text-[13px]">
        <span className="flex flex-col">
          <span className="text-muted">Training</span>
          <span>
            <b className="text-ink">{totals.sessions.done}</b> / {totals.sessions.due} sessions
          </span>
        </span>
        <span className="flex flex-col">
          <span className="text-muted">Protein on plan</span>
          <span>
            <b className="text-ink">{totals.protein.hit}</b> / {totals.protein.days} days
          </span>
        </span>
      </div>
    </section>
  )
}
