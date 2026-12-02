// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../App'
import { db, type ActivityRow } from '../data/db'

const T = Date.now() - 3600 * 1000

const run: ActivityRow = {
  id: 'hc-w1', type: 'run', startedAt: T, durationSeconds: 1864, distanceKm: 5.2, calories: 389,
  source: 'health-connect', externalId: 'w1',
  heartRate: { avgBpm: 148, maxBpm: 171, series: [[0, 120], [600, 150], [1200, 160], [1860, 165]] },
  details: {
    route: [[0, 45.5, -73.6], [600, 45.51, -73.6], [1200, 45.51, -73.59], [1864, 45.5, -73.6]],
    splits: [{ km: 1, meters: 1000, seconds: 368, pace: 368, bpm: 139 }, { km: 2, meters: 1000, seconds: 349, pace: 349, bpm: 151 }, { km: 3, meters: 200, seconds: 78, pace: 390 }],
    pace: [[0, 370], [600, 350], [1200, null], [1800, 360]],
    cadence: [[0, 166], [600, 170]],
    elevationGainM: 46,
    steps: 5210,
  },
}
const walk: ActivityRow = { id: 'm1', type: 'walk', startedAt: T - 86400 * 1000, durationSeconds: 1500, distanceKm: 2, source: 'manual', notes: 'Easy loop' }

afterEach(cleanup)
beforeEach(async () => {
  await db.activities.clear()
  await db.sessions.clear()
  await db.activities.bulkPut([run, walk])
})

let where = ''
function Spy() {
  const l = useLocation()
  where = l.pathname + l.search
  return null
}
const start = (path: string) => render(<MemoryRouter initialEntries={['/history', path]} initialIndex={1}><App /><Spy /></MemoryRouter>)

describe('workout details', () => {
  it('shows the summary and a tab for each kind of data', async () => {
    start('/activity/hc-w1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Run' })).toBeTruthy()
    const summary = screen.getByTestId('activity-summary')
    expect(within(summary).getByText('5.20')).toBeTruthy()
    expect(within(summary).getByText('31:04')).toBeTruthy()
    expect(within(summary).getByText('5:58')).toBeTruthy()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Summary', 'Splits', 'Heart', 'Route'])
    expect(screen.getByText('389')).toBeTruthy()
    expect(screen.getByText('5,210')).toBeTruthy()
    expect(screen.getByText('From your watch · via Health Connect')).toBeTruthy()
  })

  it('switches tabs in the URL, replacing the entry', async () => {
    start('/activity/hc-w1')
    fireEvent.click(await screen.findByRole('tab', { name: 'Splits' }))
    expect(screen.getByRole('tab', { name: 'Splits' }).getAttribute('aria-selected')).toBe('true')
    expect(where).toBe('/activity/hc-w1?tab=splits')
    expect(screen.getByText('0.2')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Route' }))
    expect(screen.getByTestId('scale-bar')).toBeTruthy()
    // Back leaves the screen in one step: tab changes did not push entries.
    fireEvent.click(screen.getByRole('button', { name: 'History' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'History' })).toBeTruthy()
  })

  it('opens the tab named in the URL, and the route preview opens Route', async () => {
    start('/activity/hc-w1?tab=heart')
    expect((await screen.findByRole('tab', { name: 'Heart' })).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('171')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Summary' }))
    fireEvent.click(screen.getByRole('button', { name: 'Show the route' }))
    expect(where).toBe('/activity/hc-w1?tab=route')
  })

  it('a manual activity has no tab bar and Edit opens the full form', async () => {
    start('/activity/m1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Walk' })).toBeTruthy()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.getByText('Logged by you')).toBeTruthy()
    expect(screen.getByText('Easy loop')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit activity' })).toBeTruthy()
  })

  it('editing an imported workout changes type, feel and notes and keeps every measure', async () => {
    start('/activity/hc-w1')
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText(/stay as measured/)).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Walk' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Good' }))
    fireEvent.change(within(sheet).getByRole('textbox'), { target: { value: 'Legs fresh' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const saved = await db.activities.get('hc-w1')
    expect(saved).toEqual({ ...run, type: 'walk', feel: 'good', notes: 'Legs fresh' })
    expect(screen.getByRole('heading', { level: 1, name: 'Walk' })).toBeTruthy()
    expect(screen.getByText('Felt good')).toBeTruthy()
  })
})

describe('history list', () => {
  it('marks Watch and Logged, and opens the details screen', async () => {
    render(<MemoryRouter initialEntries={['/history']}><App /><Spy /></MemoryRouter>)
    const watchRow = await screen.findByRole('link', { name: /Run · 5.2 km/ })
    expect(within(watchRow).getByText('Watch')).toBeTruthy()
    expect(within(screen.getByRole('link', { name: /Walk · 2 km/ })).getByText('Logged')).toBeTruthy()
    fireEvent.click(watchRow)
    expect(await screen.findByRole('heading', { level: 1, name: 'Run' })).toBeTruthy()
    expect(where).toBe('/activity/hc-w1')
  })
})
