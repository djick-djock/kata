// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HealthStatus } from './bridge'

const bridge = vi.hoisted(() => ({
  status: vi.fn(),
  requestAccess: vi.fn(),
  openAccessSettings: vi.fn(),
  appName: vi.fn(),
  listWorkouts: vi.fn(),
}))
vi.mock('./bridge', () => ({ health: bridge }))
vi.mock('@capacitor/app', () => ({ App: { addListener: () => Promise.resolve({ remove: () => undefined }) } }))
vi.mock('./store', () => ({ blockedRoutes: () => Promise.resolve(0) }))
vi.mock('./auto-sync', () => ({ syncAndFollow: vi.fn() }))

import WatchSettings, { changeAccess } from './WatchSettings'

const status = (granted: HealthStatus['granted']): HealthStatus => ({ availability: 'available', granted })
const all: HealthStatus['granted'] = ['exercise', 'distance', 'activeCalories', 'heartRate', 'speed', 'steps', 'cadence', 'elevation']
const old = status(['exercise', 'distance', 'activeCalories', 'heartRate'])

beforeEach(() => {
  localStorage.setItem('kata.health', JSON.stringify({ on: true, source: { app: 'x', label: 'Watch app' } }))
  bridge.appName.mockResolvedValue({ name: 'Kata test' })
  bridge.openAccessSettings.mockResolvedValue(undefined)
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
})

describe('Change access', () => {
  it('asks first, then opens Health Connect and shows the steps with the app name when reads are still missing', async () => {
    bridge.status.mockResolvedValue(old)
    bridge.requestAccess.mockResolvedValue(old)
    render(<WatchSettings />)
    fireEvent.click(await screen.findByText('Change access'))
    const steps = await screen.findByTestId('watch-steps')
    expect(steps.textContent).toBe('In Health Connect, open App permissions, then Kata test, and turn on Allow all.')
    expect(bridge.requestAccess).toHaveBeenCalledOnce()
    expect(bridge.openAccessSettings).toHaveBeenCalledOnce()
  })

  it('opens nothing and shows no steps when asking gave everything', async () => {
    bridge.status.mockResolvedValue(old)
    bridge.requestAccess.mockResolvedValue(status(all))
    render(<WatchSettings />)
    fireEvent.click(await screen.findByText('Change access'))
    await waitFor(() => expect(screen.queryByText('Change access')).toBeNull())
    expect(bridge.requestAccess).toHaveBeenCalledOnce()
    expect(bridge.openAccessSettings).not.toHaveBeenCalled()
    expect(screen.queryByTestId('watch-steps')).toBeNull()
  })

  it('changeAccess opens settings only when something is still missing', async () => {
    const b = { requestAccess: vi.fn().mockResolvedValue(status(all)), openAccessSettings: vi.fn() }
    expect(await changeAccess(b)).toEqual({ status: status(all), manual: false })
    expect(b.openAccessSettings).not.toHaveBeenCalled()
    b.requestAccess.mockResolvedValue(old)
    expect((await changeAccess(b)).manual).toBe(true)
    expect(b.openAccessSettings).toHaveBeenCalledOnce()
  })
})
