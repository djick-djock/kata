import { describe, expect, it } from 'vitest'
import type { ActivityRow, SessionRow } from '../data/db'
import { activityMonthTotals, toEntries } from '../history/calendar'
import { currentStreak, monthMarkers, monthStats } from '../history/streak'
import { activityTypeOf, isKnown, needsDetails, planImport, readFrom, summariseHeartRate, type HandledWorkout, type Workout } from './import'

const T = Date.UTC(2026, 10, 20, 12)
const MIN = 60_000
const DAY_MS = 86_400_000
const run = (over: Partial<Workout> = {}): Workout => ({ id: 'w1', sourceApp: 'gb', exerciseType: 'running', startedAt: T, endedAt: T + 30 * MIN, ...over })
const manual = (over: Partial<ActivityRow> = {}): ActivityRow => ({ id: 'm1', type: 'run', startedAt: T, durationSeconds: 1800, source: 'manual', ...over })
const session = (from: number, to: number, stepsDone = 1) => ({ id: 's', startedAt: from, finishedAt: to, stepsDone }) as SessionRow
const plan = (workouts: Workout[], e: { activities?: ActivityRow[]; sessions?: SessionRow[]; handled?: HandledWorkout[] } = {}) =>
  planImport(workouts, { activities: [], sessions: [], handled: [], ...e })

describe('types', () => {
  it.each([
    ['running', 'run'], ['running_treadmill', 'run'], ['walking', 'walk'], ['hiking', 'walk'], ['biking', 'bike'],
    ['biking_stationary', 'bike'], ['swimming_pool', 'swim'], ['swimming_open_water', 'swim'], ['yoga', 'other'], ['constructor', 'other'],
  ])('%s is %s', (from, to) => expect(activityTypeOf(from)).toBe(to))

  it('keeps the name of an unknown type in the notes, and only then', () => {
    expect(plan([run({ exerciseType: 'strength_training' })]).activities[0].notes).toBe('Strength training')
    expect(plan([run({ exerciseType: 'yoga', title: ' Morning ' })]).activities[0].notes).toBe('Morning')
    expect(plan([run({ title: 'Evening run' })]).activities[0]).not.toHaveProperty('notes')
  })
})

describe('fields', () => {
  it('imports a run with every measure', () => {
    const p = plan([run({ distanceMeters: 5204.4, caloriesKcal: 310.6, heartRate: [{ at: T, bpm: 100 }, { at: T + 5000, bpm: 110 }, { at: T + 12_000, bpm: 150 }] })])
    expect(p.activities).toEqual([{
      id: 'hc-w1', type: 'run', startedAt: T, durationSeconds: 1800, source: 'health-connect', externalId: 'w1',
      distanceKm: 5.204, calories: 311, heartRate: { avgBpm: 120, maxBpm: 150, series: [[0, 105], [10, 150]] },
    }])
  })

  it('leaves missing, zero and unusable measures out', () => {
    const bare = { id: 'hc-w1', type: 'run', startedAt: T, durationSeconds: 1800, source: 'health-connect', externalId: 'w1' }
    expect(plan([run()]).activities).toEqual([bare])
    expect(plan([run({ distanceMeters: 0, caloriesKcal: NaN, heartRate: [{ at: T, bpm: 0 }, { at: T - 1, bpm: 90 }] })]).activities).toEqual([bare])
  })

  it('keeps at most one heart-rate point per 10 seconds, in order', () => {
    const samples = Array.from({ length: 120 }, (_, i) => ({ at: T + (119 - i) * 1000, bpm: 120 }))
    expect(summariseHeartRate(samples, T, T + 2 * MIN)?.series.map((p) => p[0])).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110])
  })

  it('ignores a workout with no length or no id, without remembering it', () => {
    expect(plan([run({ endedAt: T }), run({ id: 'b', endedAt: T - 1 }), run({ id: '' }), run({ id: 'c', startedAt: NaN })])).toEqual({ activities: [], handled: [] })
  })
})

describe('details', () => {
  it('a workout read with its detail data gets details, even empty; one read without gets none', () => {
    const speed = Array.from({ length: 361 }, (_, i) => ({ at: T + i * 5000, mps: 2.8 }))
    const [a] = plan([run({ distanceMeters: 5000, detail: { speed, steps: 4000 } })]).activities
    expect(a.details).toMatchObject({ steps: 4000, splits: [{ km: 1, meters: 1000, seconds: 360 }, {}, {}, {}, {}] })
    expect(plan([run({ detail: {} })]).activities[0].details).toEqual({})
    expect(plan([run()]).activities[0]).not.toHaveProperty('details')
  })

  it('needsDetails: an imported activity of the same workout, without details or with a blocked route', () => {
    const hc = (over: Partial<ActivityRow> = {}) => manual({ id: 'hc-w1', source: 'health-connect', externalId: 'w1', ...over })
    const w = { id: 'w1', startedAt: T }
    expect(needsDetails(w, [hc()], false)?.id).toBe('hc-w1')
    expect(needsDetails(w, [hc({ startedAt: T + 59_000 })], false)).toBeDefined()
    expect(needsDetails(w, [hc({ startedAt: T + 2 * DAY_MS })], false)).toBeUndefined()
    expect(needsDetails(w, [hc({ details: {} })], true)).toBeUndefined()
    expect(needsDetails(w, [hc({ details: { routeBlocked: true } })], false)).toBeUndefined()
    expect(needsDetails(w, [hc({ details: { routeBlocked: true } })], true)).toBeDefined()
    expect(needsDetails(w, [manual({ externalId: 'w1' })], true)).toBeUndefined()
  })
})

describe('identity', () => {
  it('skips a known id', () => {
    const first = plan([run()])
    expect(plan([run()], { activities: first.activities, handled: first.handled })).toEqual({ activities: [], handled: [] })
    expect(plan([run()], { activities: first.activities })).toEqual({ activities: [], handled: [] })
    expect(plan([run(), run()]).activities).toHaveLength(1)
  })

  it('imports a later workout that reuses a known id, without replacing the first', () => {
    // Gadgetbridge numbers workouts per device and makes the id from that number: re-pairing the watch reuses old ids.
    const first = plan([run()])
    const walk = run({ exerciseType: 'walking', startedAt: T + 2 * DAY_MS, endedAt: T + 2 * DAY_MS + 30 * MIN })
    const p = plan([walk], { activities: first.activities, handled: first.handled })
    expect(p.activities).toMatchObject([{ id: `hc-w1-${walk.startedAt}`, type: 'walk', externalId: 'w1', startedAt: walk.startedAt }])
    expect(p.handled).toMatchObject([{ id: 'w1', type: 'walk', startedAt: walk.startedAt, outcome: 'imported' }])
    // Both are known from then on.
    const all = { activities: [...first.activities, ...p.activities], handled: [...first.handled, ...p.handled] }
    expect(plan([run(), walk], all)).toEqual({ activities: [], handled: [] })
    expect(isKnown(walk, all)).toBe(true)
  })

  it('still skips a known id whose times were edited, as long as they cover the old start', () => {
    const first = plan([run()])
    for (const e of [first, { activities: first.activities, handled: [] }]) {
      expect(plan([run({ startedAt: T - 5 * MIN, endedAt: T + 20 * MIN })], e)).toEqual({ activities: [], handled: [] })
    }
  })

  it('treats the same app, type and start within 60 seconds as rewritten, and remembers the new id', () => {
    const { handled } = plan([run()])
    const again = plan([run({ id: 'w2', startedAt: T + 60_000 })], { handled })
    expect(again.activities).toEqual([])
    expect(again.handled).toMatchObject([{ id: 'w2', outcome: 'rewritten' }])
  })

  it.each([
    ['61 seconds later', { startedAt: T + 61_000 }],
    ['another app', { sourceApp: 'other' }],
    ['another type', { exerciseType: 'walking' }],
  ])('imports it when it is %s', (_, over) => {
    const { handled } = plan([run()])
    expect(plan([run({ id: 'w2', ...over })], { handled }).activities).toHaveLength(1)
  })
})

describe('already logged by hand', () => {
  it('fills only what is empty and stores the id', () => {
    const w = run({ distanceMeters: 5000, caloriesKcal: 300, heartRate: [{ at: T, bpm: 140 }] })
    const p = plan([w], { activities: [manual({ distanceKm: 5.5, feel: 'hard', notes: 'Windy', durationSeconds: 1700 })] })
    expect(p.activities).toEqual([{
      id: 'm1', type: 'run', startedAt: T, durationSeconds: 1700, source: 'manual', distanceKm: 5.5, feel: 'hard', notes: 'Windy',
      externalId: 'w1', calories: 300, heartRate: { avgBpm: 140, maxBpm: 140, series: [[0, 140]] },
    }])
    expect(p.handled[0].outcome).toBe('merged')
    expect(plan([run()], { activities: [manual()] }).activities).toEqual([manual({ externalId: 'w1' })])
  })

  // The workout lasts 30 minutes.
  it.each([
    ['over half', 16, 'merged'],
    ['exactly half', 15, 'merged'],
    ['under half', 14, 'imported'],
  ])('%s overlap: %i minutes gives %s', (_, minutes, outcome) => {
    expect(plan([run()], { activities: [manual({ durationSeconds: minutes * 60 })] }).handled[0].outcome).toBe(outcome)
  })

  it('needs the same type, and one manual activity takes one workout', () => {
    expect(plan([run()], { activities: [manual({ type: 'bike' })] }).handled[0].outcome).toBe('imported')
    const two = plan([run(), run({ id: 'w2', sourceApp: 'other' })], { activities: [manual()] })
    expect(two.handled.map((h) => h.outcome)).toEqual(['merged', 'imported'])
  })

  it('fills empty details too, with splits that add up to the distance the activity shows', () => {
    const speed = Array.from({ length: 361 }, (_, i) => ({ at: T + i * 5000, mps: 3 }))
    const w = run({ distanceMeters: 5000, detail: { speed } })
    const [filled] = plan([w], { activities: [manual({ distanceKm: 4 })] }).activities
    expect(filled.details!.splits!.map((s) => s.meters)).toEqual([1000, 1000, 1000, 1000])
    const kept = { steps: 10 }
    expect(plan([w], { activities: [manual({ details: kept })] }).activities[0].details).toBe(kept)
  })

  it('picks the manual activity that overlaps most', () => {
    const p = plan([run()], { activities: [manual({ id: 'a', durationSeconds: 1000 }), manual({ id: 'b' })] })
    expect(p.activities.map((a) => a.id)).toEqual(['b'])
  })
})

describe('recorded during a Kata session', () => {
  it.each([
    ['over half', 16, 'session'],
    ['exactly half', 15, 'session'],
    ['under half', 14, 'imported'],
  ])('%s overlap: %i minutes gives %s', (_, minutes, outcome) => {
    const p = plan([run()], { sessions: [session(T, T + minutes * MIN)] })
    expect(p.handled[0].outcome).toBe(outcome)
    expect(p.activities).toHaveLength(outcome === 'imported' ? 1 : 0)
  })

  it('a session with no step done does not hide the workout', () => {
    expect(plan([run()], { sessions: [session(T, T + 30 * MIN, 0)] }).activities).toHaveLength(1)
  })
})

describe('user changes win', () => {
  it('does not touch an edited activity, even when the workout is rewritten', () => {
    const first = plan([run()])
    const edited = [{ ...first.activities[0], startedAt: T - 3600_000, type: 'walk' as const }]
    expect(plan([run(), run({ id: 'w2' })], { activities: edited, handled: first.handled }).activities).toEqual([])
  })

  it('does not bring back a deleted activity, even when the workout is rewritten', () => {
    const { handled } = plan([run()])
    expect(plan([run(), run({ id: 'w2' })], { activities: [], handled }).activities).toEqual([])
  })

  it('a workout gone from Health Connect changes nothing', () => {
    const first = plan([run()])
    expect(plan([], first)).toEqual({ activities: [], handled: [] })
  })
})

describe('readFrom', () => {
  const D = 86_400_000
  it('reads 30 days the first time and on every recent sync', () => {
    expect(readFrom(T, null)).toBe(T - 30 * D)
    expect(readFrom(T, T - D)).toBe(T - 30 * D)
  })
  it('reads further back after a long pause, but never before the chosen source', () => {
    expect(readFrom(T, T - 60 * D)).toBe(T - 62 * D)
    expect(readFrom(T, T - 60 * D, T - D)).toBe(T - D)
  })
})

it('an imported run counts in streak, calendar and stats', () => {
  const { activities } = plan([run({ distanceMeters: 5000 })])
  const entries = toEntries([], activities)
  expect(currentStreak(entries, T, 'UTC')).toBe(1)
  expect(monthStats(entries, 2026, 11, 'UTC')).toMatchObject({ activities: 1, activeDays: 1 })
  expect(monthMarkers(entries, 2026, 11, 'UTC').filter((m) => m.logged)).toMatchObject([{ day: 20, logged: true }])
  expect(activityMonthTotals(activities, 2026, 11, 'UTC')).toEqual({ distanceKm: 5, runs: 1 })
})
