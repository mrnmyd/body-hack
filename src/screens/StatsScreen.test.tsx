import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.ts'
import { addDays } from '../lib/dates.ts'
import { templateItems } from '../lib/nutrition.ts'
import { planDays } from '../lib/progress.ts'
import { StatsScreen } from './StatsScreen.tsx'

function renderOn(date: string) {
  return render(
    <MemoryRouter initialEntries={[`/stats?date=${date}`]}>
      <StatsScreen />
    </MemoryRouter>,
  )
}

afterEach(async () => {
  await Promise.all([db.dailyLogs.clear(), db.mealLogs.clear(), db.workoutLogs.clear(), db.measurements.clear()])
})

describe('StatsScreen', () => {
  it('shows the plan estimate and empty states before any data', async () => {
    renderOn('2026-12-14')
    expect(await screen.findByText('14–18 wk')).toBeInTheDocument()
    expect(screen.getByText(/Log a morning weigh-in on Today/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Coach' })).getByText('Too early')).toBeInTheDocument()
    expect(screen.getByText(/Needs 10 days with all three meals logged/)).toBeInTheDocument()
    expect(screen.getByText('this week so far')).toBeInTheDocument()
  })

  it('projects the finish, coaches and learns maintenance from four weeks of logs', async () => {
    const today = '2027-01-11'
    const dates = planDays(addDays(today, -1))
    await db.dailyLogs.bulkPut(dates.map((date, i) => ({ date, weightKg: 88 - i * 0.1, steps: 8500 })))
    await db.mealLogs.bulkAdd(
      dates.flatMap((date) =>
        ([1, 2, 3] as const).map((slot) => ({
          date,
          slot,
          items: templateItems(slot === 1 ? 'oats-eggs' : slot === 2 ? 'eggs-banana' : 'chicken-soya'),
        })),
      ),
    )
    renderOn(today)
    const coach = await screen.findByRole('region', { name: 'Coach' })
    expect(within(coach).getByText('On track')).toBeInTheDocument()
    expect(within(coach).getByText(/Losing 0\.7 kg\/week/)).toBeInTheDocument()
    expect(within(coach).getByText('Deload plus diet break due in week 8 (1 Feb–7 Feb).')).toBeInTheDocument()
    expect(screen.getByText(/Losing 0\.7 kg\/week over the last 14 days/)).toBeInTheDocument()
    expect(screen.getByText(/^Day 29 of ~\d+ \(likely\)$/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Learned maintenance' })).getByText(/≈ 2,\d{3} kcal/)).toBeInTheDocument()

    // The chart is readable without hover: keyboard steps through weigh-ins, and a table has the numbers.
    const user = userEvent.setup()
    const chart = screen.getByRole('img', { name: /Weight from/ })
    chart.focus()
    await user.keyboard('{ArrowLeft}')
    expect(within(screen.getByRole('region', { name: 'Weight chart' })).getByRole('status')).toHaveTextContent('85.3 kg weigh-in')
    expect(screen.getByText('Show the numbers')).toBeInTheDocument()
  })
})
