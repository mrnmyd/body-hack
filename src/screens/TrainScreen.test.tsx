import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.ts'
import { clearRest } from '../lib/restTimer.ts'
import { TrainScreen } from './TrainScreen.tsx'

function renderOn(date: string) {
  return render(
    <MemoryRouter initialEntries={[`/train?date=${date}`]}>
      <TrainScreen />
    </MemoryRouter>,
  )
}

const todaysLog = (date: string) => db.workoutLogs.where('date').equals(date).first()

afterEach(async () => {
  clearRest()
  await db.workoutLogs.clear()
})

describe('TrainScreen', () => {
  it('shows a rest day on Sunday', () => {
    renderOn('2026-12-20')
    expect(screen.getByRole('heading', { name: 'Rest day' })).toBeInTheDocument()
  })

  it('week 1, first session: enter the weight once, then one tap per set', async () => {
    const user = userEvent.setup()
    renderOn('2026-12-14')
    expect(await screen.findByRole('heading', { name: 'Push A' })).toBeInTheDocument()
    expect(screen.getByText(/Ramp-up week 1/)).toBeInTheDocument()

    // No weight known yet: ✓ opens the editor instead of logging.
    await user.click(screen.getByRole('button', { name: 'Log Flat barbell bench press set 1' }))
    await user.type(screen.getByLabelText('Weight in kg'), '80')
    await user.click(screen.getByRole('button', { name: 'Log Flat barbell bench press set 1' }))

    await waitFor(async () => expect((await todaysLog('2026-12-14'))?.sets).toHaveLength(1))
    const [first] = (await todaysLog('2026-12-14'))!.sets
    expect(first).toMatchObject({ exerciseId: 'bench-press', setNo: 1, weightKg: 80, reps: 5 })

    // Set 2 now follows set 1's weight: one tap logs it as planned.
    expect(await screen.findAllByText(/80 kg × 5/, { selector: 'span' })).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Log Flat barbell bench press set 2' }))
    await waitFor(async () => expect((await todaysLog('2026-12-14'))?.sets).toHaveLength(2))
    expect((await todaysLog('2026-12-14'))!.sets[1]).toMatchObject({ weightKg: 80, reps: 5, asPlanned: true })

    // Logging a set starts the rest timer (shown by RestTimerBar in the app shell).
    expect(JSON.parse(localStorage.getItem('bodyhack.rest')!)).toMatchObject({ totalSec: 180, label: 'Incline machine chest press' })
  })

  it('ticks an accessory with one tap and walks the shoulder swap chain', async () => {
    const user = userEvent.setup()
    renderOn('2026-12-14')
    await user.click(await screen.findByRole('button', { name: 'Mark Pec deck done as planned' }))
    await waitFor(async () => expect((await todaysLog('2026-12-14'))?.ticked).toEqual(['pec-deck']))

    const bench = screen.getByRole('heading', { name: 'Flat barbell bench press' }).closest('section')!
    await user.click(within(bench).getByRole('button', { name: 'Hurts 4+' }))
    expect(await screen.findByRole('heading', { name: 'Flat neutral-grip DB press' })).toBeInTheDocument()
    expect(screen.getByText(/Swapped from Flat barbell bench press/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('heading', { name: 'Flat barbell bench press' })).toBeInTheDocument()
  })

  it('links each exercise to a YouTube search for the exercise actually done', async () => {
    const user = userEvent.setup()
    renderOn('2026-12-14')
    const pecDeck = await screen.findByRole('link', { name: 'Search YouTube for Pec deck' })
    expect(pecDeck).toHaveAttribute('href', 'https://www.youtube.com/results?search_query=Pec%20deck')
    expect(pecDeck).toHaveAttribute('target', '_blank')
    expect(screen.getByRole('link', { name: 'Search YouTube for Face pull (rope)' })).toHaveAttribute(
      'href',
      'https://www.youtube.com/results?search_query=Face%20pull%20(rope)',
    )

    // After a pain swap the button searches the replacement.
    const bench = screen.getByRole('heading', { name: 'Flat barbell bench press' }).closest('section')!
    expect(within(bench).getByRole('link', { name: 'Search YouTube for Flat barbell bench press' })).toBeInTheDocument()
    await user.click(within(bench).getByRole('button', { name: 'Hurts 4+' }))
    expect(await screen.findByRole('link', { name: 'Search YouTube for Flat neutral-grip DB press' })).toBeInTheDocument()
  })

  it('finishes the session: logs the rest as planned', async () => {
    const user = userEvent.setup()
    renderOn('2026-12-14')
    await user.click(await screen.findByRole('button', { name: /Finish session/ }))
    await user.click(screen.getByRole('button', { name: 'Yes, log it all' }))

    expect(await screen.findByText('Push A complete')).toBeInTheDocument()
    const log = (await todaysLog('2026-12-14'))!
    expect(log).toMatchObject({ completed: true, prepDone: true, cardioMin: 10 })
    expect(log.ticked).toHaveLength(7) // week 1: no weights known yet, so everything is ticked
  })

  it('pre-fills from last week and suggests a weight increase', async () => {
    await db.workoutLogs.add({
      date: '2026-12-21',
      sessionId: 'push-a',
      sets: [1, 2, 3].map((setNo) => ({ exerciseId: 'bench-press', setNo, weightKg: 85, reps: 8, asPlanned: false })),
      ticked: [],
      skipped: [],
      painChecks: {},
      swaps: {},
      prepDone: true,
      completed: true,
    })
    renderOn('2026-12-28')
    expect(await screen.findByText(/Weight up\./)).toBeInTheDocument()
    expect(screen.getAllByText(/87.5 kg × 5/, { selector: 'span' })).toHaveLength(3)
  })
})

describe('deload weeks', () => {
  afterEach(async () => {
    await db.deloads.clear()
  })

  it('runs week 8 as a deload with half sets', async () => {
    renderOn('2027-02-01')
    expect(await screen.findByText(/Deload and diet-break week/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log Flat barbell bench press set 2' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Log Flat barbell bench press set 3' })).not.toBeInTheDocument()
  })

  it('offers an early deload when a lift falls two sessions in a row, and can cancel it', async () => {
    const user = userEvent.setup()
    const bench = (date: string, kg: number) => ({
      date,
      sessionId: 'push-a' as const,
      sets: [{ exerciseId: 'bench-press', setNo: 1, weightKg: kg, reps: 6, asPlanned: true }],
      ticked: [],
      skipped: [],
      painChecks: {},
      swaps: {},
      prepDone: true,
      completed: true,
    })
    await db.workoutLogs.bulkAdd([bench('2027-01-04', 92.5), bench('2027-01-11', 90), bench('2027-01-18', 87.5)])
    renderOn('2027-01-19')
    const offer = await screen.findByRole('region', { name: 'Deload suggestion' })
    expect(offer).toHaveTextContent('Flat barbell bench press fell two sessions in a row')
    await user.click(within(offer).getByRole('button', { name: 'Deload this week' }))
    expect(await screen.findByText(/Deload until Sunday, started early/)).toBeInTheDocument()
    expect(await db.deloads.toArray()).toEqual([{ from: '2027-01-19' }])
    expect(screen.queryByRole('region', { name: 'Deload suggestion' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Cancel the deload/ }))
    expect(await screen.findByRole('region', { name: 'Deload suggestion' })).toBeInTheDocument()
    expect(await db.deloads.count()).toBe(0)
  })
})
