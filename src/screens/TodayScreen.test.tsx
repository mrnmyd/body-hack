import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.ts'
import { TodayScreen } from './TodayScreen.tsx'

function renderOn(date: string) {
  return render(
    <MemoryRouter initialEntries={[`/?date=${date}`]}>
      <TodayScreen />
    </MemoryRouter>,
  )
}

const quest = (name: RegExp) => screen.getByRole('button', { name })

afterEach(async () => {
  localStorage.clear()
  await Promise.all([db.dailyLogs.clear(), db.mealLogs.clear(), db.workoutLogs.clear()])
})

describe('TodayScreen', () => {
  it("shows day 1, level 1 and today's quests", async () => {
    renderOn('2026-12-14')
    expect(await screen.findByText(/Day 1 · Week 1/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Level 1, open Journey' })).toBeInTheDocument()
    expect(quest(/Push A · Chest heavy, not done/)).toBeInTheDocument()
    expect(quest(/Shoulder rehab sets, not done/)).toBeInTheDocument()
    expect(quest(/Main meal · Chicken \+ soya curry, not done/)).toBeInTheDocument()
    expect(screen.getByText((_, el) => el?.textContent === '0 / 10 · 0 XP today')).toBeInTheDocument()
  })

  it('logs the weigh-in from its quest and starts the trend', async () => {
    const user = userEvent.setup()
    renderOn('2026-12-14')
    await user.click(await screen.findByRole('button', { name: /Morning weigh-in, not done/ }))
    await user.type(screen.getByLabelText('Weight in kg'), '88.2')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('button', { name: /Morning weigh-in, done/ })).toBeInTheDocument()
    expect((await db.dailyLogs.get('2026-12-14'))?.weightKg).toBe(88.2)
    expect(screen.getByText('88.2 kg', { selector: 'b' })).toBeInTheDocument()
  })

  it('logs a planned meal and adds water with one tap each', async () => {
    const user = userEvent.setup()
    renderOn('2026-12-14')
    await user.click(await screen.findByRole('button', { name: /Meal 1 · Protein oats \+ eggs, not done/ }))
    await user.click(screen.getByRole('button', { name: /Water 3 L or more/ }))
    await user.click(screen.getByRole('button', { name: /Water 3 L or more/ }))
    await waitFor(async () => expect((await db.dailyLogs.get('2026-12-14'))?.waterL).toBe(0.5))
    expect((await db.mealLogs.where({ date: '2026-12-14', slot: 1 }).first())?.templateId).toBe('oats-eggs')
    expect(await screen.findByRole('button', { name: /Meal 1 · Protein oats \+ eggs, done/ })).toBeInTheDocument()
  })

  it('celebrates reaching a new level once', async () => {
    const user = userEvent.setup()
    // 70 XP already (weigh-in 20, sleep 20, creatine 10, water 20); meal 1 adds 30 to reach level 2 at 100.
    await db.dailyLogs.put({ date: '2026-12-14', weightKg: 88, sleepHours: 7, creatine: true, waterL: 3 })
    renderOn('2026-12-14')
    await user.click(await screen.findByRole('button', { name: /Meal 1 · Protein oats \+ eggs, not done/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Level 2 reached' })
    await user.click(within(dialog).getByRole('button', { name: 'Keep going' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(localStorage.getItem('bodyhack.levelUpDismissed')).toBe('2')
  })

  it('counts a streak and shows drift reasons', async () => {
    const user = userEvent.setup()
    // Day 1 kept: session done and most quests done. Days 2–3 empty.
    await db.dailyLogs.put({ date: '2026-12-14', weightKg: 88, sleepHours: 7, creatine: true, waterL: 3, steps: 6000 })
    await db.workoutLogs.add({
      date: '2026-12-14',
      sessionId: 'push-a',
      sets: [],
      ticked: ['face-pull'],
      skipped: [],
      painChecks: {},
      swaps: {},
      prepDone: true,
      completed: true,
    })
    renderOn('2026-12-17')
    await user.click(await screen.findByRole('button', { name: /drift meter/ }))
    expect(screen.getByText('Missed 2 sessions in the last 7 days')).toBeInTheDocument()
    expect(screen.getByText(/0 days/)).toBeInTheDocument() // the two missed days broke the streak
    expect(screen.getByText(/best 1/)).toBeInTheDocument()
  })
})
