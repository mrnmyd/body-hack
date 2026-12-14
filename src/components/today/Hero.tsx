import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { PROFILE } from '../../data/profile.ts'
import type { Drift, Streak } from '../../lib/progress.ts'

const R = 52
const CIRC = 2 * Math.PI * R

type HeroProps = { bodyFatPct: number; startBodyFatPct: number; trendKg?: number; measuredOn?: string }

/** Progress ring from the starting body fat to the 10% goal, with the weight trend beside it. */
export function HeroCard({ bodyFatPct, startBodyFatPct, trendKg, measuredOn }: HeroProps) {
  const goal = PROFILE.goal.bodyFatPct
  const progress = Math.min(1, Math.max(0, (startBodyFatPct - bodyFatPct) / (startBodyFatPct - goal)))
  const change = trendKg === undefined ? undefined : trendKg - PROFILE.start.weightKg
  return (
    <section className="flex items-center gap-4.5 rounded-3xl border border-line bg-surface p-4.5">
      <div className="relative size-[124px] shrink-0">
        <svg width="124" height="124" viewBox="0 0 124 124" role="img" aria-label={`${Math.round(progress * 100)}% of the way to ${goal}% body fat`}>
          <circle cx="62" cy="62" r={R} fill="none" stroke="#1f2938" strokeWidth="12" />
          <motion.circle
            cx="62"
            cy="62"
            r={R}
            fill="none"
            stroke="#b8f35a"
            strokeWidth="12"
            strokeLinecap="round"
            transform="rotate(-90 62 62)"
            initial={{ strokeDasharray: `0 ${CIRC}` }}
            animate={{ strokeDasharray: `${Math.max(progress * CIRC, 0.01)} ${CIRC}` }}
            transition={{ duration: 1, ease: 'easeOut' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[28px] font-bold">{bodyFatPct.toFixed(1)}%</span>
          <span className="text-[11px] text-muted">body fat</span>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div>
          <div className="text-[11px] font-semibold tracking-widest text-lime">GOAL {goal}%</div>
          <div className="font-display text-lg font-semibold">
            {PROFILE.goal.weightKg.min}–{PROFILE.goal.weightKg.max} kg
          </div>
        </div>
        <div className="text-[13px] leading-snug text-ink-soft">
          {trendKg === undefined ? (
            'Log a weigh-in to start your trend'
          ) : (
            <>
              Trend <b className="text-ink">{trendKg.toFixed(1)} kg</b>
              {change !== undefined && Math.abs(change) >= 0.05 && (
                <span className={change < 0 ? 'text-lime' : 'text-amber'}> {change > 0 ? '+' : '−'}{Math.abs(change).toFixed(1)}</span>
              )}
            </>
          )}
        </div>
        <div className="text-xs text-muted">{measuredOn ? `Waist and neck from ${measuredOn}` : `Starting measurements (${PROFILE.start.waistIn} in waist)`}</div>
      </div>
    </section>
  )
}

const DRIFT_TONE = { steady: 'text-lime', watch: 'text-amber', drifting: 'text-coral' } as const
const DRIFT_LABEL = { steady: 'Steady', watch: 'Watch', drifting: 'Drifting' } as const

export function StatTiles({ streak, drift }: { streak: Streak; drift: Drift }) {
  const [showDrift, setShowDrift] = useState(false)
  const tile = 'flex flex-col gap-1.5 rounded-[18px] border border-line bg-surface p-3 text-left'
  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-3 gap-2.5">
        <div className={tile}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffb547" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8 0 4 3 7 7 7z" />
          </svg>
          <span className="font-display text-xl font-bold">
            {streak.current} {streak.current === 1 ? 'day' : 'days'}
          </span>
          <span className="text-[11px] text-muted">streak · best {streak.best}</span>
        </div>
        <div className={tile}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#56d4f5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" />
          </svg>
          <span className="font-display text-xl font-bold">{streak.shields}</span>
          <span className="text-[11px] text-muted">{streak.shields === 1 ? 'shield' : 'shields'} · 1 per 7 days</span>
        </div>
        <button type="button" className={tile} onClick={() => setShowDrift((s) => !s)} aria-expanded={showDrift}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={DRIFT_TONE[drift.level]}>
            <path d="M4 18a8 8 0 1 1 16 0" />
            <path d={drift.level === 'steady' ? 'M12 18l-4-6' : drift.level === 'watch' ? 'M12 18V10' : 'M12 18l4-6'} />
          </svg>
          <span className={`font-display text-xl font-bold ${DRIFT_TONE[drift.level]}`}>{DRIFT_LABEL[drift.level]}</span>
          <span className="text-[11px] text-muted">drift meter</span>
        </button>
      </div>
      {showDrift && (
        <div className="rounded-2xl border border-line bg-surface px-3.5 py-3 text-[13px] leading-relaxed text-ink-soft">
          {drift.reasons.length ? (
            <ul className="flex list-disc flex-col gap-1 pl-4">
              {drift.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          ) : (
            'Nothing drifting: sessions done, meals logged, weight trend heading the right way.'
          )}
        </div>
      )}
    </div>
  )
}

/** Shown once per level reached; dismissal is remembered on this device. */
export function LevelUp({ level, onClose }: { level: number | null; onClose: () => void }) {
  return (
    <AnimatePresence>
      {level !== null && (
        <motion.div
          role="dialog"
          aria-label={`Level ${level} reached`}
          className="fixed inset-0 z-30 flex items-center justify-center bg-ground/80 p-8 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="flex w-full max-w-xs flex-col items-center gap-2 rounded-3xl border border-lime-line bg-gradient-to-b from-lime-deep to-surface p-7 text-center"
            initial={{ scale: 0.6, y: 30 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 16 }}
          >
            <div className="text-[11px] font-semibold tracking-widest text-lime">LEVEL UP</div>
            <div className="font-display text-6xl font-bold">{level}</div>
            <p className="text-sm text-ink-soft">Every level is days of the plan done right. Keep stacking them.</p>
            <button type="button" onClick={onClose} className="mt-2 h-12 w-full rounded-2xl bg-lime font-bold text-ground">
              Keep going
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
