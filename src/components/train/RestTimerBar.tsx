import { useEffect, useRef } from 'react'
import { clearRest, extendRest, useRest } from '../../lib/restTimer.ts'
import { useNow } from '../../lib/useNow.ts'

/** Floating rest timer above the tab bar. Vibrates (Android) when the rest is over. */
export function RestTimerBar() {
  const rest = useRest()
  const now = useNow(500)
  const buzzed = useRef<number | null>(null)

  const remainingMs = rest ? rest.endsAt - now.getTime() : 0
  const over = rest !== null && remainingMs <= 0

  useEffect(() => {
    if (!rest || !over) return
    if (buzzed.current !== rest.endsAt) {
      buzzed.current = rest.endsAt
      navigator.vibrate?.([200, 100, 200])
    }
    // Leave "Go" on screen briefly, then clear.
    if (remainingMs < -8000) clearRest()
  }, [rest, over, remainingMs])

  if (!rest) return null
  const secs = Math.max(0, Math.ceil(remainingMs / 1000))
  const pct = Math.min(100, (1 - remainingMs / (rest.totalSec * 1000)) * 100)

  return (
    <div className="fixed inset-x-0 bottom-[100px] z-10 mx-auto max-w-md px-3" role="timer" aria-live="off">
      <div
        className={`flex items-center gap-3 overflow-hidden rounded-2xl border px-4 py-2.5 backdrop-blur ${over ? 'border-lime-line bg-lime-deep/95' : 'border-cyan-line bg-cyan-deep/95'}`}
      >
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs text-muted">{over ? `Go: ${rest.label}` : `Rest · then ${rest.label}`}</div>
          <div className={`font-display text-2xl font-bold ${over ? 'text-lime' : 'text-cyan'}`}>
            {over ? 'Go!' : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`}
          </div>
          <div className="mt-1 h-1 rounded bg-line">
            <div className={`h-full rounded ${over ? 'bg-lime' : 'bg-cyan'}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
        {!over && (
          <button type="button" onClick={() => extendRest(30)} className="h-11 rounded-xl border border-cyan-line px-3 text-sm font-semibold text-[#bfeaf7]">
            +30 s
          </button>
        )}
        <button type="button" onClick={clearRest} className="h-11 rounded-xl border border-cyan-line px-3 text-sm font-semibold text-[#bfeaf7]">
          {over ? 'OK' : 'Skip'}
        </button>
      </div>
    </div>
  )
}
