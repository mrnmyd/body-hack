import { useState } from 'react'
import type { Achievement } from '../../lib/achievements.ts'
import { shortDate } from '../../lib/dates.ts'

const COLLAPSED = 8

/** Earned badges first (newest first), then the locked ones in plan order. */
export function AchievementGrid({ achievements }: { achievements: Achievement[] }) {
  const [all, setAll] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const earned = achievements.filter((a) => a.earnedOn).sort((a, b) => b.earnedOn!.localeCompare(a.earnedOn!))
  const ordered = [...earned, ...achievements.filter((a) => !a.earnedOn)]
  const shown = all ? ordered : ordered.slice(0, COLLAPSED)
  const sel = achievements.find((a) => a.id === selected)

  return (
    <section className="flex flex-col gap-3" aria-label="Achievements">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold">Achievements</h2>
        <span className="text-[13px] text-muted">
          <b className="text-ink">{earned.length}</b> of {achievements.length}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        {shown.map((a) => {
          const got = !!a.earnedOn
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => setSelected((s) => (s === a.id ? null : a.id))}
              aria-pressed={selected === a.id}
              aria-label={`${a.label}, ${got ? `earned ${shortDate(a.earnedOn!)}` : 'locked'}`}
              className="flex flex-col items-center gap-1.5"
            >
              <span
                className={`flex size-14 items-center justify-center rounded-2xl border-2 font-display text-[15px] font-bold ${
                  got ? 'border-lime bg-lime-deep text-lime' : 'border-line-strong bg-surface text-[#4a5a72]'
                } ${selected === a.id ? 'ring-2 ring-cyan ring-offset-2 ring-offset-ground' : ''}`}
              >
                {a.mark}
              </span>
              <span className={`text-center text-[11px] leading-tight ${got ? 'text-ink-soft' : 'text-muted'}`}>{a.label}</span>
            </button>
          )
        })}
      </div>
      {sel && (
        <div className={`rounded-2xl border bg-surface px-3.5 py-3 text-[13px] leading-relaxed ${sel.earnedOn ? 'border-lime-line' : 'border-line'}`}>
          <div className="font-semibold text-ink">{sel.label}</div>
          <div className="text-ink-soft">{sel.detail}</div>
          <div className={sel.earnedOn ? 'text-lime' : 'text-muted'}>
            {sel.earnedOn ? `Earned ${shortDate(sel.earnedOn, true)}` : (sel.progress ?? 'Not yet')}
          </div>
        </div>
      )}
      {achievements.length > COLLAPSED && (
        <button type="button" onClick={() => setAll((a) => !a)} className="self-center text-[13px] font-semibold text-cyan">
          {all ? 'Show fewer' : `Show all ${achievements.length}`}
        </button>
      )}
    </section>
  )
}
