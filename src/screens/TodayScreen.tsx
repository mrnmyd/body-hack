import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { HeroCard, LevelUp, StatTiles } from '../components/today/Hero.tsx'
import { ChoiceEditor, NumberEditor, QuestRow } from '../components/today/QuestRow.tsx'
import { PROFILE } from '../data/profile.ts'
import { db } from '../db/db.ts'
import { useDay } from '../db/useDay.ts'
import { usePlanDays } from '../db/usePlanDays.ts'
import { navyBodyFatMale } from '../lib/bodyFat.ts'
import { dayPlan, slotItems } from '../lib/nutrition.ts'
import { driftFor, levelFor, streakFor, totalXp } from '../lib/progress.ts'
import { nextUp, questsFor, xpForDay, type Quest, type QuestId } from '../lib/quests.ts'
import { dayNumber, weekNumber } from '../lib/schedule.ts'
import { rollingAverage } from '../lib/trend.ts'
import { useToday } from '../lib/useToday.ts'

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

const DISMISSED_LEVEL = 'bodyhack.levelUpDismissed'
const START_BF = navyBodyFatMale(PROFILE.heightCm, PROFILE.start.waistIn, PROFILE.start.neckIn)

const NEXT_ACTION: Record<QuestId, string> = {
  weigh: 'Log weight',
  checkin: 'Check in',
  sleep: 'Log sleep',
  meal1: 'Log meal 1',
  meal4: 'Log snack',
  meal2: 'Log meal 2',
  meal3: 'Log meal 3',
  creatine: 'Mark taken',
  train: 'Start session',
  rehab: 'Open session',
  water: '+250 ml',
  steps: 'Log steps',
}

export function TodayScreen() {
  const { today, now } = useToday()
  const { search } = useLocation()
  const navigate = useNavigate()
  const days = usePlanDays(today)
  const { daily, updateDaily, saveMeal } = useDay(today)
  const measurement = useLiveQuery(() => db.measurements.orderBy('date').last(), [])
  const [open, setOpen] = useState<QuestId | null>(null)
  const [dismissedLevel, setDismissedLevel] = useState(() => Number(localStorage.getItem(DISMISSED_LEVEL) ?? 0))

  const todayData = days?.find((d) => d.date === today)
  const xp = days ? totalXp(days) : 0
  const lvl = levelFor(xp)

  if (!days || !todayData) return null

  const quests = questsFor(todayData)
  const day = dayNumber(today)
  const plan = dayPlan(today)
  const streak = streakFor(days, today)
  const drift = driftFor(days, today)
  const weighIns = days.flatMap((d) => (d.daily?.weightKg !== undefined ? [{ date: d.date, weightKg: d.daily.weightKg }] : []))
  const trendKg = rollingAverage(weighIns).at(-1)?.weightKg
  const bodyFat =
    measurement?.waistIn && measurement.neckIn ? navyBodyFatMale(PROFILE.heightCm, measurement.waistIn, measurement.neckIn) : START_BF
  const doneCount = quests.filter((q) => q.done).length
  const next = nextUp(quests, now.getHours())
  const dateLabel = new Date(`${today}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  const go = (path: string) => navigate(`${path}${search}`)

  function act(q: Quest) {
    switch (q.id) {
      case 'weigh':
      case 'sleep':
      case 'steps':
        return setOpen((o) => (o === q.id ? null : q.id))
      case 'meal1':
      case 'meal2':
      case 'meal3':
      case 'meal4': {
        if (q.done) return go('/fuel')
        const slot = plan.slots.find((s) => `meal${s.slot}` === q.id)!
        return void saveMeal(slot.slot, slot.defaultTemplate, slotItems(slot, slot.defaultTemplate, { alcoholNight: !!daily.alcohol }))
      }
      case 'creatine':
        return void updateDaily((d) => ({ ...d, creatine: !d.creatine }))
      case 'water':
        return void updateDaily((d) => ({ ...d, waterL: (d.waterL ?? 0) + 0.25 }))
      case 'train':
      case 'rehab':
        return go('/train')
      case 'checkin':
        return go('/journey/check-in')
    }
  }

  const saveDaily = (patch: { weightKg?: number; sleepHours?: number; steps?: number }) => {
    void updateDaily((d) => ({ ...d, ...patch }))
    setOpen(null)
  }

  const editors: Partial<Record<QuestId, ReactNode>> = {
    weigh: (
      <NumberEditor label="Weight in kg" unit="kg" placeholder="Fasted weight" min={30} max={250} onSave={(weightKg) => saveDaily({ weightKg })} />
    ),
    sleep: (
      <ChoiceEditor label="Hours slept" options={[5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9]} onPick={(sleepHours) => saveDaily({ sleepHours })} />
    ),
    steps: (
      <NumberEditor label="Steps today" unit="steps" placeholder="From your phone" min={0} max={100000} integer onSave={(steps) => saveDaily({ steps })} />
    ),
  }

  // Celebrate a level reached with today's quests, once.
  const levelBeforeToday = levelFor(xp - xpForDay(quests)).level
  const levelUp = lvl.level > levelBeforeToday && lvl.level > dismissedLevel ? lvl.level : null

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[13px] text-muted">
            {day >= 1 ? `${dateLabel} · Day ${day} · Week ${weekNumber(today)}` : `${dateLabel} · the plan starts Mon 14 Dec`}
          </span>
          <h1 className="font-display text-[26px] font-bold tracking-tight">
            {greeting(now.getHours())}, {PROFILE.name}
          </h1>
        </div>
        <Link
          to={`/journey${search}`}
          aria-label={`Level ${lvl.level}, open Journey`}
          className="flex size-12 shrink-0 flex-col items-center justify-center rounded-2xl border border-line-strong bg-surface-2"
        >
          <span className="text-[10px] font-semibold text-cyan">LVL</span>
          <span className="font-display text-lg leading-none font-bold">{lvl.level}</span>
        </Link>
      </header>

      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-xs text-muted">
          <span>
            XP <b className="text-cyan">{xp.toLocaleString('en-US')}</b> / {lvl.nextAt.toLocaleString('en-US')}
          </span>
          <span>Next: level {lvl.level + 1}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#2e9bd6] to-cyan transition-[width] duration-700"
            style={{ width: `${((xp - lvl.levelStart) / (lvl.nextAt - lvl.levelStart)) * 100}%` }}
          />
        </div>
      </div>

      <HeroCard bodyFatPct={bodyFat} startBodyFatPct={START_BF} trendKg={trendKg} measuredOn={measurement?.date} />

      <StatTiles streak={streak} drift={drift} />

      {next ? (
        <section className="flex flex-col gap-3 rounded-3xl border border-lime-line bg-gradient-to-br from-lime-deep to-surface to-60% p-4.5">
          <span className="text-[11px] font-semibold tracking-widest text-lime">NEXT UP</span>
          <div>
            <div className="font-display text-xl font-semibold">{next.title}</div>
            <div className="mt-1 text-sm text-ink-soft">{next.detail}</div>
          </div>
          <button
            type="button"
            onClick={() => act(next)}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-[14px] bg-lime font-bold text-ground"
          >
            {NEXT_ACTION[next.id]} <span className="text-xs font-semibold opacity-70">+{next.xp} XP</span>
          </button>
        </section>
      ) : (
        <section className="rounded-3xl border border-lime-line bg-lime-deep p-5 text-center">
          <div className="font-display text-xl font-bold">Perfect day</div>
          <div className="text-sm text-[#dce7cf]">Every quest done. +50 XP bonus.</div>
        </section>
      )}

      <div className="mt-1 flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold">Daily quests</h2>
        <span className="text-[13px] text-muted">
          <b className="text-ink">{doneCount}</b> / {quests.length} · {xpForDay(quests)} XP today
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {quests.map((q) => (
          <QuestRow key={q.id} quest={q} onTap={() => act(q)} editor={editors[q.id]} open={open === q.id} />
        ))}
      </div>

      <LevelUp
        level={levelUp}
        onClose={() => {
          localStorage.setItem(DISMISSED_LEVEL, String(lvl.level))
          setDismissedLevel(lvl.level)
        }}
      />
    </div>
  )
}
