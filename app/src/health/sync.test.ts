// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listActivities } from '../data/activities'
import { KataDB } from '../data/db'
import type { HealthBridge, HealthStatus, WorkoutSummary } from './bridge'
import { getConnection, saveConnection, withSource } from './connection'
import { syncNow } from './sync'

const NOW = Date.UTC(2026, 11, 1, 12)
const MIN = 60_000
const gb = { app: 'gb', label: 'Gadgetbridge' }
const w = (over: Partial<WorkoutSummary> = {}): WorkoutSummary => ({ id: 'w1', sourceApp: 'gb', exerciseType: 'running', startedAt: NOW - 60 * MIN, endedAt: NOW - 30 * MIN, modifiedAt: NOW - 10 * MIN, ...over })
const all: HealthStatus = { availability: 'available', granted: ['exercise', 'distance', 'activeCalories', 'totalCalories', 'heartRate'] }

function bridge(workouts: WorkoutSummary[], status: HealthStatus = all) {
  return {
    status: vi.fn(async () => status),
    requestAccess: vi.fn(async () => status),
    openAccessSettings: vi.fn(async () => {}),
    listWorkouts: vi.fn(async () => ({ workouts, sources: [gb] })),
    readMeasures: vi.fn(async () => ({ distance: [{ from: NOW - 60 * MIN, to: NOW - 30 * MIN, value: 5000 }], activeCalories: [{ from: NOW - 60 * MIN, to: NOW - 30 * MIN, value: 300 }] })),
  } satisfies HealthBridge
}
let n = 0
let store: KataDB
const sync = (b: HealthBridge) => syncNow(b, store, () => NOW)

beforeEach(() => {
  localStorage.clear()
  store = new KataDB(`sync-${++n}`)
  saveConnection({ on: true, source: gb })
})

describe('syncNow', () => {
  it('imports a workout with its measures and records the sync', async () => {
    const b = bridge([w()])
    expect(await sync(b)).toEqual({ state: 'done', added: 1, waiting: 0 })
    expect(await listActivities(store)).toMatchObject([{ id: 'hc-w1', distanceKm: 5, calories: 300 }])
    expect(b.listWorkouts).toHaveBeenCalledWith({ from: NOW - 30 * 24 * 60 * MIN, to: NOW, source: 'gb' })
    expect(getConnection()).toEqual({ on: true, source: gb, lastSync: NOW, lastAdded: 1 })
  })

  it('reads the measures of new workouts only', async () => {
    const b = bridge([w()])
    await sync(b)
    expect(await sync(b)).toEqual({ state: 'done', added: 0, waiting: 0 })
    expect(b.readMeasures).toHaveBeenCalledOnce()
  })

  it('imports a new workout that reuses the id of an imported one, and keeps both', async () => {
    await sync(bridge([w({ startedAt: NOW - 3 * 24 * 60 * MIN, endedAt: NOW - 3 * 24 * 60 * MIN + 30 * MIN })]))
    // The old record is gone from Health Connect: the app wrote the new workout over it.
    expect(await sync(bridge([w({ exerciseType: 'walking' })]))).toEqual({ state: 'done', added: 1, waiting: 0 })
    expect((await listActivities(store)).map((a) => a.type).sort()).toEqual(['run', 'walk'])
  })

  it('waits for a workout that was just written, then imports it', async () => {
    expect(await sync(bridge([w({ modifiedAt: NOW - 59_000 })]))).toEqual({ state: 'done', added: 0, waiting: 1 })
    expect(await listActivities(store)).toEqual([])
    expect(await sync(bridge([w({ modifiedAt: NOW - 60_000 })]))).toMatchObject({ added: 1 })
  })

  it('ignores workouts from before a source change', async () => {
    saveConnection({ on: true, source: gb, since: NOW - 50 * MIN })
    expect(await sync(bridge([w(), w({ id: 'w2', startedAt: NOW - 40 * MIN })]))).toMatchObject({ added: 1 })
    expect((await listActivities(store)).map((a) => a.id)).toEqual(['hc-w2'])
  })

  it('runs one sync at a time', async () => {
    const b = bridge([w()])
    const [x, y] = await Promise.all([sync(b), sync(b)])
    expect(x).toBe(y)
    expect(b.listWorkouts).toHaveBeenCalledOnce()
  })

  it('does nothing when off or without a source', async () => {
    for (const c of [{ on: false, source: gb }, { on: true }]) {
      saveConnection(c)
      const b = bridge([w()])
      expect(await sync(b)).toEqual({ state: 'off' })
      expect(b.status).not.toHaveBeenCalled()
    }
  })

  it('writes nothing when disconnected while reading', async () => {
    const b = bridge([w()])
    b.readMeasures.mockImplementation(async () => { saveConnection({ on: false, source: gb }); return { distance: [], activeCalories: [] } })
    expect(await sync(b)).toEqual({ state: 'off' })
    expect(await listActivities(store)).toEqual([])
  })

  it('reports no access and no Health Connect', async () => {
    expect(await sync(bridge([w()], { ...all, granted: ['heartRate'] }))).toEqual({ state: 'denied' })
    expect(await sync(bridge([w()], { availability: 'update', granted: [] }))).toEqual({ state: 'unavailable' })
  })

  it.each([['DENIED', 'denied'], ['BUSY', 'busy'], ['FAILED', 'failed'], [undefined, 'failed']])('error code %s is %s, keeps the last sync, and the next sync works', async (code, state) => {
    const b = bridge([w()])
    b.readMeasures.mockRejectedValueOnce(Object.assign(new Error('x'), { code }))
    expect(await sync(b)).toEqual({ state })
    expect(await listActivities(store)).toEqual([])
    expect(getConnection().lastSync).toBeUndefined()
    expect(await sync(b)).toMatchObject({ added: 1 })
  })
})

describe('connection', () => {
  it('survives damaged storage', () => {
    for (const bad of ['{', '3', 'null', '[]']) {
      localStorage.setItem('kata.health', bad)
      expect(getConnection()).toEqual({ on: false })
    }
  })
  it('only a different source starts from now', () => {
    const first = withSource({ on: true }, gb, NOW)
    expect(first).toEqual({ on: true, source: gb })
    const synced = { ...first, on: false, lastSync: 5 }
    expect(withSource(synced, gb, NOW)).toEqual({ ...synced, on: true })
    expect(withSource(synced, { app: 'x', label: 'X' }, NOW)).toEqual({ on: true, source: { app: 'x', label: 'X' }, since: NOW })
  })
})
