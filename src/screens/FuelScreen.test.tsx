import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.ts'
import { sumMacros, templateItems } from '../lib/nutrition.ts'
import { FuelScreen } from './FuelScreen.tsx'

function renderOn(date: string) {
  return render(
    <MemoryRouter initialEntries={[`/fuel?date=${date}`]}>
      <FuelScreen />
    </MemoryRouter>,
  )
}

const meal = (date: string, slot: 1 | 2 | 3) => db.mealLogs.where({ date, slot }).first()

afterEach(async () => {
  localStorage.clear()
  await Promise.all([db.mealLogs.clear(), db.dailyLogs.clear()])
})

describe('FuelScreen', () => {
  it('logs a planned meal with one tap and updates the totals', async () => {
    const user = userEvent.setup()
    renderOn('2026-12-14')
    await user.click(await screen.findByRole('button', { name: 'Log Meal 1: Protein oats + eggs' }))

    await waitFor(async () => expect(await meal('2026-12-14', 1)).toBeDefined())
    const logged = (await meal('2026-12-14', 1))!
    expect(logged.templateId).toBe('oats-eggs')
    expect(logged.items.map((i) => i.foodId)).toEqual(['oats', 'toned-milk', 'egg'])
    const kcal = Math.round(sumMacros(templateItems('oats-eggs')).kcal)
    expect(await screen.findByText(String(kcal))).toBeInTheDocument() // the calorie ring
    expect(screen.getByText(`${(1800 - kcal).toLocaleString('en-US')} kcal left`)).toBeInTheDocument()
  })

  it("follows the rotation: Friday's meal 3 is rohu, Saturday's is the pork thali treat", async () => {
    renderOn('2026-12-18')
    expect(await screen.findByRole('region', { name: 'Main meal: Rohu fish curry + soya side' })).toBeInTheDocument()
  })

  it('shows the Sunday rest-day variant', async () => {
    renderOn('2026-12-20')
    expect(await screen.findByText(/rest day · 1,700 kcal target/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Snack: Curd + cucumber' })).toBeInTheDocument()
  })

  it('changes grams before logging', async () => {
    const user = userEvent.setup()
    renderOn('2026-12-14')
    const card = await screen.findByRole('region', { name: 'Main meal: Chicken + soya curry' })
    await user.click(within(card).getByRole('button', { name: 'Change' }))
    await user.click(within(card).getByRole('button', { name: 'Less Rice' }))
    expect(within(card).getAllByText('175 g rice (cooked)').length).toBeGreaterThan(0)
    await user.click(within(card).getByRole('button', { name: /^Log Main meal/ }))
    await waitFor(async () => expect((await meal('2026-12-14', 3))?.items[0]).toMatchObject({ foodId: 'rice', qty: 175 }))
  })

  it('alcohol night: counts drinks and drops rice and dal from meal 3', async () => {
    const user = userEvent.setup()
    renderOn('2026-12-19')
    await user.click(await screen.findByRole('button', { name: 'Alcohol night' }))
    await user.click(await screen.findByRole('button', { name: 'One more Pegs (30 ml)' }))
    await user.click(screen.getByRole('button', { name: 'One more Pegs (30 ml)' }))
    await waitFor(async () => expect((await db.dailyLogs.get('2026-12-19'))?.alcohol).toEqual({ pegs: 2, beers: 0 }))
    expect(await screen.findByText(/includes 200 kcal of drinks/)).toBeInTheDocument()
    const card = screen.getByRole('region', { name: 'Main meal: Pork thali' })
    expect(within(card).queryByText('150 g rice (cooked)')).toBeNull()
    expect(within(card).queryByText(/masoor/)).toBeNull()
    expect(within(card).getByText(/no rice or dal tonight/)).toBeInTheDocument()
  })

  it('warns about a second alcohol night in the same week', async () => {
    await db.dailyLogs.put({ date: '2026-12-15', alcohol: { pegs: 2, beers: 0 } })
    await db.dailyLogs.put({ date: '2026-12-19', alcohol: { pegs: 0, beers: 0 } })
    renderOn('2026-12-19')
    expect(await screen.findByText(/Second alcohol night this week/)).toBeInTheDocument()
  })

  it('tracks water and creatine', async () => {
    const user = userEvent.setup()
    renderOn('2026-12-14')
    await user.click(await screen.findByRole('button', { name: '+250 ml' }))
    await user.click(screen.getByRole('button', { name: '+250 ml' }))
    await user.click(screen.getByRole('checkbox', { name: 'Creatine 3–5 g taken' }))
    await waitFor(async () => expect(await db.dailyLogs.get('2026-12-14')).toMatchObject({ waterL: 0.5, creatine: true }))
  })
})

describe('diet-break week', () => {
  it('shows the 2,400 kcal target, the 4 pm snack and the extra rice', async () => {
    const user = userEvent.setup()
    renderOn('2027-02-01')
    expect(await screen.findByText(/Diet-break week: about 2,400 kcal/)).toBeInTheDocument()
    expect(screen.getByText(/diet break · 2,400 kcal target/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Log Diet-break snack: Oats + milk + banana' }))
    await waitFor(async () => expect((await db.mealLogs.where({ date: '2027-02-01', slot: 4 }).first())?.templateId).toBe('oats-milk-banana'))
    const main = screen.getByRole('region', { name: 'Main meal: Chicken + soya curry' })
    expect(within(main).getAllByText('300 g rice (cooked)').length).toBeGreaterThan(0)
  })
})
