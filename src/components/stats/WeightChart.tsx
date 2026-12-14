import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { PROFILE } from '../../data/profile.ts'
import { addDays, daysBetween, shortDate, type ISODate } from '../../lib/dates.ts'
import { GOAL_KG, type Forecast } from '../../lib/stats.ts'
import type { WeighIn } from '../../lib/trend.ts'

const W = 340
const PLOT_H = 190
const AXIS_H = 22
const L = 30
const R = 10
const T = 10

const DAILY = 'var(--color-chart-daily)'
const TREND = 'var(--color-chart-trend)'
const f = (n: number) => n.toFixed(1)

type Props = { weighIns: WeighIn[]; trend: WeighIn[]; forecast: Forecast; today: ISODate }

function niceStep(range: number) {
  return range <= 4 ? 1 : range <= 10 ? 2 : 4
}

/** Daily weigh-ins as dots, the 7-day trend as a line, the goal zone, and the projection to it. */
export function WeightChart({ weighIns, trend, forecast, today }: Props) {
  const [mode, setMode] = useState<'goal' | 'recent'>('goal')
  const [active, setActive] = useState<number | null>(null)
  const start = PROFILE.startDate
  const end = forecast.kind === 'projected' ? forecast.late : forecast.kind === 'plan' ? forecast.late : today
  const x0 = mode === 'goal' ? start : [start, addDays(today, -27)].sort().at(-1)!
  const x1 = mode === 'goal' ? [end, addDays(today, 7)].sort().at(-1)! : today
  const shown = weighIns.filter((w) => w.date >= x0 && w.date <= x1)
  const shownTrend = trend.filter((w) => w.date >= x0 && w.date <= x1)
  const values = [...shown.map((w) => w.weightKg), ...(mode === 'goal' ? [PROFILE.start.weightKg, PROFILE.goal.weightKg.min - 1] : [])]
  const hi = values.length ? Math.ceil(Math.max(...values) + 0.3) : PROFILE.start.weightKg + 1
  const lo = values.length ? Math.floor(Math.min(...values) - 0.3) : PROFILE.goal.weightKg.min - 1
  const span = Math.max(1, daysBetween(x0, x1))
  const X = (d: ISODate) => L + (daysBetween(x0, d) / span) * (W - L - R)
  const Y = (kg: number) => T + ((hi - kg) / (hi - lo)) * (PLOT_H - T - 4)
  const step = niceStep(hi - lo)
  const ticks: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v)

  const xLabels: { date: ISODate; text: string }[] =
    mode === 'goal'
      ? [{ date: start, text: shortDate(start) }]
      : Array.from({ length: 5 }, (_, i) => addDays(x0, i * 7))
          .filter((d) => d <= x1)
          .map((d) => ({ date: d, text: shortDate(d) }))
  if (mode === 'goal') {
    for (let d = addDays(start, 1); d <= x1; d = addDays(d, 1)) {
      if (d.endsWith('-01') && daysBetween(start, d) > 12) xLabels.push({ date: d, text: new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { month: 'short' }) })
    }
  }

  // The finish date has priority, then the first date; month labels too close to either are dropped.
  const finishLabel = mode === 'goal' && forecast.kind === 'projected' ? { date: forecast.likely, text: shortDate(forecast.likely), strong: true } : undefined
  const placed: { date: ISODate; text: string; strong?: boolean }[] = []
  for (const l of [...(finishLabel ? [finishLabel] : []), ...xLabels]) {
    // The first label is drawn from its date rightwards, so its middle sits ~20 units later.
    const mid = (d: ISODate) => X(d) + (d === x0 ? 20 : 0)
    if (placed.every((p) => Math.abs(mid(p.date) - mid(l.date)) >= 40)) placed.push(l)
  }

  const trendPath = shownTrend.map((t, i) => `${i ? 'L' : 'M'}${f(X(t.date))} ${f(Y(t.weightKg))}`).join('')
  const last = trend.at(-1)
  const projecting = mode === 'goal' && forecast.kind === 'projected' && last
  const zoneTop = Y(PROFILE.goal.weightKg.max)
  const zoneBottom = Y(PROFILE.goal.weightKg.min)
  const activeW = active === null ? undefined : shown[active]
  const activeTrend = activeW && trend.find((t) => t.date === activeW.date)

  function pick(e: PointerEvent<SVGSVGElement>) {
    if (!shown.length) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * W
    let best = 0
    shown.forEach((w, i) => {
      if (Math.abs(X(w.date) - x) < Math.abs(X(shown[best].date) - x)) best = i
    })
    setActive(best)
  }
  function key(e: KeyboardEvent<SVGSVGElement>) {
    if (!shown.length) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const d = e.key === 'ArrowLeft' ? -1 : 1
      setActive((a) => Math.min(shown.length - 1, Math.max(0, (a ?? shown.length) + d)))
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4" aria-label="Weight chart">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">Weight</h2>
        <div className="flex rounded-full bg-surface-2 p-0.5 text-xs font-semibold" role="group" aria-label="Chart range">
          {(['goal', 'recent'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m)
                setActive(null)
              }}
              className={`rounded-full px-3 py-1.5 ${mode === m ? 'bg-lime text-ground' : 'text-ink-soft'}`}
            >
              {m === 'goal' ? 'To goal' : '4 weeks'}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted" aria-hidden="true">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-chart-daily" /> Daily
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-chart-trend" /> 7-day trend
        </span>
        {mode === 'goal' && forecast.kind === 'projected' && (
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-chart-trend" /> Projection
          </span>
        )}
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${PLOT_H + AXIS_H}`}
          className="w-full touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-cyan"
          role="img"
          aria-label={`Weight from ${shortDate(x0)} to ${shortDate(x1)}${last ? `, 7-day trend ${last.weightKg.toFixed(1)} kg` : ''}. Use the arrow keys to read each weigh-in.`}
          tabIndex={0}
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
          onKeyDown={key}
          onBlur={() => setActive(null)}
        >
          {ticks.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--color-line)" strokeWidth="1" />
              <text x={L - 6} y={Y(v) + 3.5} textAnchor="end" fontSize="10" fill="var(--color-muted)" className="tabular-nums">
                {v}
              </text>
            </g>
          ))}
          {zoneBottom > T && zoneTop < PLOT_H && (
            <g>
              <rect x={L} y={zoneTop} width={W - L - R} height={zoneBottom - zoneTop} fill="var(--color-lime)" opacity="0.12" />
              <text x={W - R - 4} y={zoneTop - 4} textAnchor="end" fontSize="10" fill="var(--color-ink-soft)">
                Goal {PROFILE.goal.weightKg.min}–{PROFILE.goal.weightKg.max} kg
              </text>
            </g>
          )}
          {projecting && forecast.kind === 'projected' && (
            <g>
              <path
                d={`M${f(X(last.date))} ${f(Y(last.weightKg))}L${f(X(forecast.early))} ${f(Y(GOAL_KG))}L${f(X(forecast.late))} ${f(Y(GOAL_KG))}Z`}
                fill={TREND}
                opacity="0.14"
              />
              <line x1={X(last.date)} y1={Y(last.weightKg)} x2={X(forecast.likely)} y2={Y(GOAL_KG)} stroke={TREND} strokeWidth="2" strokeDasharray="6 4" />
              <circle cx={X(forecast.likely)} cy={Y(GOAL_KG)} r="5" fill={TREND} stroke="var(--color-surface)" strokeWidth="2" />
            </g>
          )}
          {shown.map((w, i) => (
            <circle key={w.date} cx={X(w.date)} cy={Y(w.weightKg)} r={mode === 'goal' ? 2.5 : 3.5} fill={DAILY} opacity={active === null || active === i ? 1 : 0.55} />
          ))}
          {trendPath && <path d={trendPath} fill="none" stroke={TREND} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
          {activeW && (
            <g>
              <line x1={X(activeW.date)} x2={X(activeW.date)} y1={T} y2={PLOT_H - 4} stroke="var(--color-ink-soft)" strokeWidth="1" />
              <circle cx={X(activeW.date)} cy={Y(activeW.weightKg)} r="5" fill={DAILY} stroke="var(--color-surface)" strokeWidth="2" />
            </g>
          )}
          <line x1={L} x2={W - R} y1={PLOT_H - 4} y2={PLOT_H - 4} stroke="var(--color-line-strong)" strokeWidth="1" />
          {placed.map((l) => (
            <text
              key={l.date}
              x={Math.min(X(l.date), W - R - 14)}
              y={PLOT_H + 12}
              textAnchor={l.date === x0 ? 'start' : 'middle'}
              fontSize="10"
              fontWeight={l.strong ? 600 : 400}
              fill={l.strong ? 'var(--color-ink)' : 'var(--color-muted)'}
            >
              {l.text}
            </text>
          ))}
        </svg>
        {activeW && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 rounded-xl border border-line-strong bg-ground/95 px-2.5 py-1.5 text-xs shadow-lg"
            style={{ left: `${(X(activeW.date) / W) * 100}%`, transform: `translateX(${X(activeW.date) > W / 2 ? '-105%' : '5%'})` }}
          >
            <div className="text-muted">{shortDate(activeW.date)}</div>
            <div>
              <b className="text-ink">{activeW.weightKg.toFixed(1)} kg</b> <span className="text-muted">weigh-in</span>
            </div>
            {activeTrend && (
              <div>
                <b className="text-ink">{activeTrend.weightKg.toFixed(1)} kg</b> <span className="text-muted">7-day trend</span>
              </div>
            )}
          </div>
        )}
      </div>

      {weighIns.length === 0 ? (
        <p className="text-[13px] text-muted">Log a morning weigh-in on Today to start the chart.</p>
      ) : (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer">Show the numbers</summary>
          <table className="mt-2 w-full tabular-nums">
            <thead>
              <tr className="text-left">
                <th className="py-1 font-medium">Date</th>
                <th className="py-1 text-right font-medium">Weigh-in</th>
                <th className="py-1 text-right font-medium">7-day trend</th>
              </tr>
            </thead>
            <tbody className="text-ink-soft">
              {weighIns
                .slice(-14)
                .reverse()
                .map((w) => (
                  <tr key={w.date} className="border-t border-line">
                    <td className="py-1">{shortDate(w.date)}</td>
                    <td className="py-1 text-right">{w.weightKg.toFixed(1)}</td>
                    <td className="py-1 text-right">{trend.find((t) => t.date === w.date)?.weightKg.toFixed(1)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  )
}
