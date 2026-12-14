import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../db/db.ts'
import { FakeDrive } from '../../test/fakeDrive.ts'

// Google's popup can't run in tests: sign-in hands back a token straight away.
vi.mock('../../db/googleAuth.ts', () => {
  let token: string | undefined
  return {
    driveConfigured: true,
    currentToken: () => token,
    loadGis: () => Promise.resolve(),
    signIn: vi.fn(async () => (token = 'test-token')),
    signOut: () => (token = undefined),
  }
})

let drive: FakeDrive

beforeEach(() => {
  vi.resetModules()
  drive = new FakeDrive()
  vi.stubGlobal('fetch', drive.fetch)
})

afterEach(async () => {
  vi.unstubAllGlobals()
  localStorage.clear()
  await Promise.all([db.dailyLogs.clear(), db.photos.clear()])
})

async function renderSection() {
  const { DriveSection } = await import('./DriveSection.tsx')
  return render(<DriveSection />)
}

describe('DriveSection', () => {
  it('connects, syncs this phone to Drive and records the backup', async () => {
    const user = userEvent.setup()
    await db.dailyLogs.put({ date: '2027-01-04', weightKg: 86.4 })
    await renderSection()
    await user.click(screen.getByRole('button', { name: 'Connect Google Drive' }))
    expect(await screen.findByText(/^Synced /)).toBeInTheDocument()
    expect([...drive.files.values()].map((f) => f.name).sort()).toEqual(['BodyHack', 'bodyhack-data.json'])
    expect(localStorage.getItem('bodyhack.lastBackup')).not.toBeNull()
    expect(JSON.parse(localStorage.getItem('bodyhack.drive')!)).toMatchObject({ connected: true })
  })

  it('on a new phone, asks which copy to keep and restores Drive’s on a second tap', async () => {
    const user = userEvent.setup()
    // Another phone already synced.
    const { driveClient } = await import('../../db/drive.ts')
    const { pushToDrive } = await import('../../db/driveSync.ts')
    const { BodyHackDB } = await import('../../db/db.ts')
    const other = new BodyHackDB(`other-${Math.random()}`)
    await other.dailyLogs.put({ date: '2027-01-04', weightKg: 85 })
    await pushToDrive(driveClient('test-token', drive.fetch), {}, { database: other })
    await other.delete()

    await db.dailyLogs.put({ date: '2027-01-05', weightKg: 99 })
    await renderSection()
    await user.click(screen.getByRole('button', { name: 'Connect Google Drive' }))
    expect(await screen.findByText(/Drive already has BodyHack data/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Use Drive’s copy on this phone' }))
    expect(await db.dailyLogs.count()).toBe(1) // nothing replaced yet
    await user.click(screen.getByRole('button', { name: 'Tap again: replace this phone’s data' }))
    expect(await screen.findByText(/Restored from Drive: 1 days/)).toBeInTheDocument()
    await waitFor(async () => expect(await db.dailyLogs.toArray()).toEqual([{ date: '2027-01-04', weightKg: 85 }]))
  })
})
