import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { exportBackup, LAST_BACKUP_KEY } from '../db/backup.ts'
import { db } from '../db/db.ts'
import { BackupScreen } from './BackupScreen.tsx'
import { CheckInScreen } from './CheckInScreen.tsx'
import { JourneyScreen } from './JourneyScreen.tsx'

const SUN = '2026-12-20'

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/journey', element: <JourneyScreen /> },
      { path: '/journey/check-in', element: <CheckInScreen /> },
      { path: '/journey/backup', element: <BackupScreen /> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

afterEach(async () => {
  localStorage.clear()
  await Promise.all([db.dailyLogs.clear(), db.meals.clear(), db.workouts.clear(), db.measurements.clear(), db.progressPhotos.clear()])
})

describe('JourneyScreen', () => {
  it('starts at stage 1 with nothing earned and no backup yet', async () => {
    renderAt(`/journey?date=2026-12-14`)
    expect(await screen.findByText('Stage 1 / 12')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Stage 1, Wake-up Call, you are here' })).toBeInTheDocument()
    const details = screen.getByRole('region', { name: 'Stage 1 details' })
    expect(within(details).getByText(/under 0\.1% to clear it/)).toBeInTheDocument()
    expect(screen.getByText((_, el) => el?.textContent === '0 of 24')).toBeInTheDocument()
    expect(screen.getByText(/Not synced, no backup/)).toBeInTheDocument()
    expect(screen.getByText(/Waist and neck · in 6 days · photos due/)).toBeInTheDocument()
  })

  it('shows a boss stage when picked', async () => {
    const user = userEvent.setup()
    renderAt(`/journey?date=2026-12-14`)
    await user.click(await screen.findByRole('button', { name: 'Stage 5, Waist Breaker' }))
    const details = screen.getByRole('region', { name: 'Stage 5 details' })
    expect(within(details).getByText('Boss: Waist < 35 in · Best 37 in')).toBeInTheDocument()
  })
})

describe('Sunday check-in', () => {
  it('saves waist and neck, clears a stage and marks the week done', async () => {
    const user = userEvent.setup()
    const router = renderAt(`/journey/check-in?date=${SUN}`)
    const waist = await screen.findByRole('textbox', { name: 'Waist in inches' })
    expect(waist).toHaveValue('37') // pre-filled from the start
    await user.click(screen.getByRole('button', { name: 'Less waist' }))
    await user.click(screen.getByRole('button', { name: 'Less waist' }))
    expect(waist).toHaveValue('36.5')
    expect(within(screen.getByRole('region', { name: 'Body fat estimate' })).getByText('20.1%')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Save check-in/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/journey'))
    // Optional measurements were not touched, so the pre-filled ones are not stored as new data.
    expect(await db.measurements.get(SUN)).toMatchObject({ date: SUN, waistIn: 36.5, neckIn: 16 })
    expect(await screen.findByText('Stage 2 / 12')).toBeInTheDocument()
    expect(screen.getByText(/Done 20 Dec · waist 36.5 in/)).toBeInTheDocument()
  })

  it('stores a progress photo for the day', async () => {
    const user = userEvent.setup()
    renderAt(`/journey/check-in?date=${SUN}`)
    const input = await screen.findByLabelText('Add front photo')
    await user.upload(input, new File([new Uint8Array([9, 9, 9])], 'front.jpg', { type: 'image/jpeg' }))
    await waitFor(async () => expect(await db.progressPhotos.count()).toBe(1))
    expect((await db.progressPhotos.toArray())[0]).toMatchObject({ date: SUN, pose: 'front' })
    expect(await screen.findByLabelText('Replace front photo')).toBeInTheDocument()
  })
})

describe('Backup', () => {
  it('downloads a backup and records when', async () => {
    const user = userEvent.setup()
    URL.createObjectURL = () => 'blob:test'
    URL.revokeObjectURL = () => {}
    await db.dailyLogs.put({ date: SUN, weightKg: 87 })
    renderAt(`/journey/backup?date=${SUN}`)
    await user.click(await screen.findByRole('button', { name: 'Back up now' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Backup ready: 1 days · 0 sessions · 0 meals · 0 check-ins · 0 photos.')
    expect(localStorage.getItem(LAST_BACKUP_KEY)).not.toBeNull()
  })

  it('restores a file only after a second tap', async () => {
    const user = userEvent.setup()
    await db.measurements.put({ date: SUN, waistIn: 36, neckIn: 16 })
    const json = JSON.stringify(await exportBackup())
    await db.measurements.clear()
    await db.dailyLogs.put({ date: '2027-01-01', weightKg: 99 })

    renderAt(`/journey/backup?date=${SUN}`)
    await user.upload(await screen.findByLabelText('Choose backup file'), new File([json], 'b.json', { type: 'application/json' }))
    const replace = await screen.findByRole('button', { name: 'Replace this phone’s data' })
    expect(screen.getByText(/1 check-ins/)).toBeInTheDocument()
    await user.click(replace)
    expect(await db.dailyLogs.count()).toBe(1) // not yet
    await user.click(screen.getByRole('button', { name: 'Tap again: replace everything' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Restored')
    expect(await db.dailyLogs.count()).toBe(0)
    expect(await db.measurements.get(SUN)).toMatchObject({ date: SUN, waistIn: 36, neckIn: 16 })
  })

  it('rejects a file that is not a backup', async () => {
    const user = userEvent.setup()
    renderAt(`/journey/backup?date=${SUN}`)
    await user.upload(await screen.findByLabelText('Choose backup file'), new File(['{"hello":1}'], 'x.json', { type: 'application/json' }))
    expect(await screen.findByRole('status')).toHaveTextContent('This is not a BodyHack backup file.')
  })
})
