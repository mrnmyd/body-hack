import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { AchievementGrid } from '../components/journey/AchievementGrid.tsx'
import { Avatar } from '../components/journey/Avatar.tsx'
import { StageMap } from '../components/journey/StageMap.tsx'
import { ScreenHeader } from '../components/ScreenHeader.tsx'
import { PROFILE } from '../data/profile.ts'
import { LAST_BACKUP_KEY } from '../db/backup.ts'
import { db } from '../db/db.ts'
import { useDriveSync } from '../db/useDriveSync.ts'
import { usePlanDays } from '../db/usePlanDays.ts'
import { achievementsFor } from '../lib/achievements.ts'
import { daysBetween, shortDate, toISODate } from '../lib/dates.ts'
import { bodyFatHistory, checkInStatus, currentBodyFat, leanness, stagesFor } from '../lib/journey.ts'
import { levelFor, totalXp } from '../lib/progress.ts'
import { rollingAverage } from '../lib/trend.ts'
import { useToday } from '../lib/useToday.ts'

/** Body fat still to lose; a tiny gap must not read as "0.0%". */
const gap = (pct: number) => (pct < 0.05 ? 'under 0.1%' : `${pct.toFixed(1)}%`)

export function JourneyScreen() {
  const { today, now } = useToday()
  const { search } = useLocation()
  const days = usePlanDays(today)
  const measurements = useLiveQuery(() => db.measurements.orderBy('date').toArray(), [])
  const photoDates = useLiveQuery(async () => (await db.photos.toArray()).map((p) => p.date), [])
  const [picked, setPicked] = useState<number | null>(null)
  const drive = useDriveSync()

  if (!days || !measurements || !photoDates) return null

  const xp = totalXp(days)
  const history = bodyFatHistory(measurements)
  const bf = currentBodyFat(history)
  const stages = stagesFor(history)
  const current = stages.find((s) => s.current)
  const selected = stages[(picked ?? current?.n ?? 12) - 1]
  const weighIns = days.flatMap((d) => (d.daily?.weightKg !== undefined ? [{ date: d.date, weightKg: d.daily.weightKg }] : []))
  const weightNow = rollingAverage(weighIns).at(-1)?.weightKg ?? PROFILE.start.weightKg
  const achievements = achievementsFor({ days, measurements, today })
  const boss = selected.boss && achievements.find((a) => a.id === selected.boss)
  const status = checkInStatus(today, measurements, photoDates)
  const lastBackup = localStorage.getItem(LAST_BACKUP_KEY)
  const backupAge = lastBackup ? daysBetween(toISODate(new Date(lastBackup)), toISODate(now)) : undefined

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader
        eyebrow={`Level ${levelFor(xp).level} · ${xp.toLocaleString('en-US')} XP`}
        title="Journey to 10%"
        aside={<span className="pb-1 text-xs font-semibold text-lime">{current ? `Stage ${current.n} / 12` : 'All 12 cleared'}</span>}
      />

      <section className="grid grid-cols-2 gap-2.5 rounded-3xl border border-line bg-surface p-3.5" aria-label="Now and goal">
        <div className="flex flex-col items-center gap-1">
          <Avatar t={leanness(bf)} label={`Avatar now, at ${bf.toFixed(1)}% body fat`} />
          <span className="font-display text-lg font-bold">{bf.toFixed(1)}%</span>
          <span className="text-[11px] text-muted">Now · {weightNow.toFixed(1)} kg</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <Avatar t={1} goal label={`Avatar at the goal of ${PROFILE.goal.bodyFatPct}% body fat`} />
          <span className="font-display text-lg font-bold text-lime">{PROFILE.goal.bodyFatPct}%</span>
          <span className="text-[11px] text-muted">
            Goal · {PROFILE.goal.weightKg.min}–{PROFILE.goal.weightKg.max} kg
          </span>
        </div>
      </section>

      <StageMap stages={stages} selected={selected.n} onSelect={setPicked} />

      <section
        aria-label={`Stage ${selected.n} details`}
        className={`flex flex-col gap-1.5 rounded-[20px] border bg-surface px-4 py-3.5 ${selected.current ? 'border-lime-line' : 'border-line'}`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-[17px] font-semibold">
            Stage {selected.n} · {selected.name}
          </span>
          <span className="shrink-0 text-xs text-muted">
            {selected.fromPct}% → {selected.toPct}%
          </span>
        </div>
        <span className="text-[13px] leading-snug text-ink-soft">{selected.text}</span>
        <span className="text-xs text-muted">
          {selected.cleared
            ? `Cleared ${selected.clearedOn ? shortDate(selected.clearedOn) : 'at the start'}.`
            : selected.current
              ? `You are here: ${gap(bf - selected.toPct)} to clear it, measured at the Sunday check-in.`
              : `${gap(bf - selected.toPct)} to go.`}
        </span>
        {boss && (
          <span className={`text-xs font-semibold ${boss.earnedOn ? 'text-lime' : 'text-amber'}`}>
            {boss.earnedOn ? `Boss beaten ${shortDate(boss.earnedOn)}: ${boss.label}` : `Boss: ${boss.label}${boss.progress ? ` · ${boss.progress}` : ''}`}
          </span>
        )}
      </section>

      <AchievementGrid achievements={achievements} />

      <div className="flex flex-col gap-2.5">
        <Link to={`/journey/check-in${search}`} className="flex items-center justify-between gap-3 rounded-[18px] border border-line bg-surface px-4 py-3.5">
          <span className="flex flex-col">
            <span className="font-semibold">Sunday check-in</span>
            <span className="text-xs text-muted">
              {status.thisWeek
                ? `Done ${shortDate(status.thisWeek.date)}${status.thisWeek.waistIn ? ` · waist ${status.thisWeek.waistIn} in` : ''}`
                : status.daysToSunday === 0
                  ? 'Due today: waist and neck'
                  : `Waist and neck · in ${status.daysToSunday} ${status.daysToSunday === 1 ? 'day' : 'days'}`}
              {status.photosDue ? ' · photos due' : ''}
            </span>
          </span>
          <span className={`text-sm font-semibold ${status.thisWeek ? 'text-lime' : 'text-cyan'}`}>{status.thisWeek ? 'Edit' : 'Open'}</span>
        </Link>
        <Link to={`/journey/backup${search}`} className="flex items-center justify-between gap-3 rounded-[18px] border border-line bg-surface px-4 py-3.5">
          <span className="flex flex-col">
            <span className="font-semibold">Backup</span>
            <span className={`text-xs ${backupAge === undefined || backupAge >= 7 || drive.status.kind === 'conflict' || (drive.dirty && drive.status.kind === 'needs-sign-in') ? 'text-amber' : 'text-muted'}`}>
              {drive.status.kind === 'conflict'
                ? 'Google Drive needs a decision'
                : drive.stored.connected && drive.dirty && drive.status.kind === 'needs-sign-in'
                  ? 'Drive: changes waiting, tap to sync'
                  : backupAge === undefined
                    ? 'Never backed up: your data lives only on this phone'
                    : `${drive.stored.connected ? 'Drive synced' : 'Last backup'} ${backupAge === 0 ? 'today' : `${backupAge} ${backupAge === 1 ? 'day' : 'days'} ago`}`}
            </span>
          </span>
          <span className="text-sm font-semibold text-cyan">Open</span>
        </Link>
      </div>
    </div>
  )
}
