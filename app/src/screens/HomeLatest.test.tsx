// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../App'
import { db, type ActivityRow, type SessionRow } from '../data/db'

const DAY = 86400 * 1000
const now = Date.now()

const run: ActivityRow = { id: 'run1', type: 'run', startedAt: now - 3 * DAY, durationSeconds: 1864, distanceKm: 5.2, source: 'health-connect', externalId: 'w1' }
const walk: ActivityRow = { id: 'walk1', type: 'walk', startedAt: now, durationSeconds: 1500, distanceKm: 2, source: 'manual' }
const stretch: SessionRow = {
  id: 's1', startedAt: now - DAY, finishedAt: now - DAY + 600000, routineName: 'Morning stretch', category: 'stretch', mode: 'play-all',
  durationSeconds: 600, stepsDone: 5, stepsTotal: 5, roundsDone: 1, roundsTotal: 1, percent: 100, completed: true,
}

afterEach(cleanup)
beforeEach(async () => {
  await db.activities.clear()
  await db.sessions.clear()
  await db.routines.clear()
})

const start = () => render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>)

describe('Home latest', () => {
  it('is hidden when nothing was done', async () => {
    start()
    expect(await screen.findByTestId('week')).toBeTruthy()
    expect(screen.queryByTestId('latest')).toBeNull()
  })

  it('shows the newest entry of each type, newest first, and opens its details', async () => {
    await db.activities.bulkPut([run, walk])
    await db.sessions.put(stretch)
    start()
    const grid = await screen.findByTestId('latest')
    const tiles = within(grid).getAllByRole('link')
    expect(tiles).toHaveLength(3)
    expect(tiles.map((t) => t.querySelector('.ltile__label')?.textContent)).toEqual(['Walk', 'Stretch', 'Run'])
    expect(within(tiles[0]).getByText('Today')).toBeTruthy()
    expect(within(tiles[1]).getByText('Morning stretch')).toBeTruthy()
    expect(within(tiles[2]).getByText('5.2 km')).toBeTruthy()
    expect(within(tiles[2]).getByText('3 days ago')).toBeTruthy()

    fireEvent.click(tiles[2])
    expect(await screen.findByRole('heading', { level: 1, name: 'Run' })).toBeTruthy()
    expect(screen.getByTestId('activity-summary')).toBeTruthy()
  })
})
