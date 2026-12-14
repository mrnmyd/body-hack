import type { StageStatus } from '../../lib/journey.ts'

const W = 350
const H = 470

/** Winding road from stage 1 at the bottom to stage 12 at the top. */
const POINTS = Array.from({ length: 12 }, (_, i) => ({ x: 175 + Math.sin(i * 1.05) * 105, y: 440 - (i / 11) * 410 }))
const f = (n: number) => n.toFixed(1)
const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(2)}%`
const path = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)} ${f(p.y)}`).join('')

type Props = { stages: StageStatus[]; selected: number; onSelect: (n: number) => void }

export function StageMap({ stages, selected, onSelect }: Props) {
  const reached = stages.findIndex((s) => s.current)
  const doneUpTo = reached === -1 ? stages.length : reached + 1
  return (
    <div className="relative mx-auto overflow-hidden rounded-3xl border border-line bg-[#0e141d]" style={{ width: '100%', maxWidth: W, aspectRatio: `${W} / ${H}` }}>
      <div className="absolute inset-0">
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="absolute inset-0 size-full">
          <path d={path(POINTS)} fill="none" stroke="#1f2938" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
          {doneUpTo > 1 && (
            <path d={path(POINTS.slice(0, doneUpTo))} fill="none" stroke="#b8f35a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </svg>
        {stages.map((s, i) => {
          const p = POINTS[i]
          const size = s.current ? 44 : 34
          const right = p.x < W / 2
          const isSel = s.n === selected
          const ring = isSel ? 'border-cyan' : s.cleared || s.current ? 'border-lime' : s.boss ? 'border-amber-line' : 'border-line-strong'
          const tone = s.cleared ? 'bg-lime text-ground' : s.current ? 'bg-ground text-lime' : s.boss ? 'bg-surface text-amber' : 'bg-surface text-muted'
          return (
            <div key={s.n}>
              <button
                type="button"
                onClick={() => onSelect(s.n)}
                aria-label={`Stage ${s.n}, ${s.name}${s.cleared ? ', cleared' : s.current ? ', you are here' : ''}`}
                aria-pressed={isSel}
                className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 p-0 font-display text-[13px] font-bold ${ring} ${tone} ${
                  s.current ? 'shadow-[0_0_0_6px_rgba(184,243,90,0.15),0_0_24px_rgba(184,243,90,0.45)]' : ''
                }`}
                style={{ left: pct(p.x, W), top: pct(p.y, H), width: size, height: size }}
              >
                {s.cleared ? '✓' : s.boss ? '★' : s.n}
              </button>
              <span
                aria-hidden="true"
                className={`absolute w-[120px] -translate-y-1/2 truncate text-[11px] ${s.current ? 'text-lime' : s.cleared ? 'text-ink-soft' : 'text-muted'} ${right ? 'text-left' : 'text-right'}`}
                style={{ top: pct(p.y, H), left: `calc(${pct(p.x, W)} ${right ? '+' : '-'} ${right ? size / 2 + 8 : size / 2 + 128}px)` }}
              >
                {s.current ? 'YOU · ' : ''}
                {s.name}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
