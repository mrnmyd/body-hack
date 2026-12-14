import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/db.ts'
import { TodayScreen } from './TodayScreen.tsx'

describe('TodayScreen', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 14, 19, 30)) // Mon 14 Dec 2026, 7:30 pm
  })
  afterEach(async () => {
    vi.useRealTimers()
    await db.dailyLogs.clear()
  })

  it("shows day 1 and today's session", () => {
    render(<TodayScreen />)
    expect(screen.getByText(/Day 1 · Week 1/)).toBeInTheDocument()
    expect(screen.getByText('Push A · Chest heavy')).toBeInTheDocument()
    expect(screen.getByText(/Ramp-up week 1/)).toBeInTheDocument()
  })

  it('saves the morning weigh-in to the database', async () => {
    render(<TodayScreen />)
    await userEvent.type(screen.getByLabelText('Weight in kg'), '88.2')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('✓ 88.2 kg')).toBeInTheDocument()
    expect((await db.dailyLogs.get('2026-12-14'))?.weightKg).toBe(88.2)
  })
})
