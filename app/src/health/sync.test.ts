// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listActivities } from '../data/activities'
import { KataDB } from '../data/db'
import type { HealthBridge, HealthStatus, RawMeasures, RouteResult, WorkoutSummary } from './bridge'
import { getConnection, saveConnection, withSource } from './connection'
import { blockedRoutes } from './store'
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
    appName: vi.fn(async () => ({ name: 'Kata' })),
    listWorkouts: vi.fn(async () => ({ workouts, sources: [gb] })),
    readMeasures: vi.fn(async (_o: Parameters<HealthBridge['readMeasures']>[0]): Promise<RawMeasures> => ({ distance: [{ from: NOW - 60 * MIN, to: NOW - 30 * MIN, value: 5000 }], activeCalories: [{ from: NOW - 60 * MIN, to: NOW - 30 * MIN, value: 300 }] })),
    requestRoute: vi.fn(async (): Promise<RouteResult> => ({ state: 'none' })),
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

describe('details', () => {
  const start = NOW - 60 * MIN
  const end = NOW - 30 * MIN
  const speed = Array.from({ length: 361 }, (_, i) => ({ at: start + i * 5000, mps: 2.78 }))
  const route = (n = 1801): RouteResult => ({ state: 'data', points: Array.from({ length: n }, (_, i) => ({ at: start + i * 1000, lat: 45 + i * 0.000025, lon: -73 })) })
  /** A bridge whose workout has speed samples and the given route. */
  function detailed(workouts: WorkoutSummary[], r: RouteResult, status: HealthStatus = all) {
    const b = bridge(workouts, status)
    b.readMeasures.mockImplementation(async () => ({ distance: [{ from: start, to: end, value: 5000 }], speed, steps: [{ from: start, to: end, value: 4200 }], route: r }))
    return b
  }
  /** An activity imported before details existed, then edited by the user. */
  const old = { id: 'hc-w1', type: 'walk' as const, startedAt: start, durationSeconds: 1800, distanceKm: 5, feel: 'hard' as const, notes: 'Mine', source: 'health-connect', externalId: 'w1' }

  it('a new import has its details, and the route is read by the workout id', async () => {
    const b = detailed([w()], route())
    await sync(b)
    expect(b.readMeasures).toHaveBeenCalledWith({ from: start, to: end, source: 'gb', id: 'w1' })
    const [a] = await listActivities(store)
    expect(a.details!.splits).toHaveLength(5)
    expect(a.details!.route!.length).toBeGreaterThanOrEqual(2)
    expect(a.details).toMatchObject({ steps: 4200 })
  })

  it('fills an activity imported before, keeps what the user changed, and does it once', async () => {
    await store.activities.put(old)
    await store.settings.put({ key: 'health.handled', value: [{ id: 'w1', sourceApp: 'gb', type: 'run', startedAt: start, outcome: 'imported' }] })
    const b = detailed([w()], route())
    expect(await sync(b)).toEqual({ state: 'done', added: 0, waiting: 0 })
    const a = (await listActivities(store))[0]
    expect(a).toMatchObject({ type: 'walk', feel: 'hard', notes: 'Mine', distanceKm: 5 })
    expect(a.details!.splits).toHaveLength(5)
    await sync(b)
    expect(b.readMeasures).toHaveBeenCalledOnce()
  })

  it('never touches a manual activity, another workout under a reused id, or a deleted one', async () => {
    await store.activities.bulkPut([
      { ...old, id: 'm', source: 'manual' },
      { ...old, id: 'hc-w2', externalId: 'w2', startedAt: start - 3 * 24 * 60 * MIN },
    ])
    await store.settings.put({ key: 'health.handled', value: [
      { id: 'w1', sourceApp: 'gb', type: 'run', startedAt: start, outcome: 'merged' },
      { id: 'w2', sourceApp: 'gb', type: 'run', startedAt: start, outcome: 'imported' },
      { id: 'w3', sourceApp: 'gb', type: 'run', startedAt: start, outcome: 'imported' },
    ] })
    const b = detailed([w(), w({ id: 'w2' }), w({ id: 'w3' })], route())
    await sync(b)
    expect(b.readMeasures).not.toHaveBeenCalled()
    expect((await listActivities(store)).every((a) => a.details === undefined)).toBe(true)
  })

  it('waits for a workout that is still settling', async () => {
    await store.activities.put(old)
    const b = detailed([w({ modifiedAt: NOW - 30_000 })], route())
    await sync(b)
    expect(b.readMeasures).not.toHaveBeenCalled()
  })

  it('a route that needs consent is marked, and read once routes are allowed', async () => {
    await sync(detailed([w()], { state: 'consent' }))
    expect((await listActivities(store))[0].details).toMatchObject({ routeBlocked: true })
    expect(await blockedRoutes(store)).toBe(1)

    const still = detailed([w()], route())
    await sync(still)
    expect(still.readMeasures).not.toHaveBeenCalled()

    const allowed = detailed([w()], route(), { ...all, granted: [...all.granted, 'route'] })
    await sync(allowed)
    const a = (await listActivities(store))[0]
    expect(a.details!.route!.length).toBeGreaterThanOrEqual(2)
    expect(a.details).not.toHaveProperty('routeBlocked')
    expect(await blockedRoutes(store)).toBe(0)
  })

  it('a workout with no detail data is read once and stored as empty', async () => {
    const b = bridge([w()])
    await sync(b)
    await sync(b)
    expect((await listActivities(store))[0].details).toEqual({})
    expect(b.readMeasures).toHaveBeenCalledOnce()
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
