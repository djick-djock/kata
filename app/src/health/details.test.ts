import { describe, expect, it } from 'vitest'
import type { ActivityRow } from '../data/db'
import { ascentOf, buildDetails, cadenceSeries, cleanRoute, fitTrack, haversine, paceSeries, simplifyRoute, splitsOf, trackFromSpeed, type Located } from './details'
import { summariseHeartRate } from './import'

const T = Date.UTC(2026, 10, 20, 7)
const S = 1000
const MIN = 60 * S
/** Metres per degree of latitude. */
const LAT_M = haversine({ lat: 45, lon: -73 }, { lat: 46, lon: -73 })

/** A straight run north at `mps`, one point per second, with a small zigzag so it is not a line. */
function line(seconds: number, mps: number, from = T): Located[] {
  return Array.from({ length: seconds + 1 }, (_, i) => ({ at: from + i * S, lat: 45 + (i * mps) / LAT_M, lon: -73 + (i % 2) * 0.000002, alt: 50 + 20 * Math.sin(i / 300) }))
}
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)

describe('route cleaning', () => {
  it('drops points outside the workout, invalid, inaccurate, repeated or impossible', () => {
    const ok = (s: number, lat = 45 + s * 3 / LAT_M): Located => ({ at: T + s * S, lat, lon: -73 })
    const pts: Located[] = [
      ok(3), ok(0), ok(1),
      { ...ok(-1) }, { ...ok(1000) },
      { at: T + 2 * S, lat: 0, lon: 0 }, { at: T + 2 * S, lat: 91, lon: 0 }, { at: T + 2 * S, lat: NaN, lon: 0 },
      { ...ok(2), acc: 80 },
      { ...ok(1), lat: 45.1 }, // same time as a kept point
      ok(4, 45.01), // 1 km in a second
      ok(5),
    ]
    expect(cleanRoute(pts, T, T + 600 * S, 'run').map((p) => (p.at - T) / S)).toEqual([0, 1, 3, 5])
  })

  it('lets a bike go faster than a run', () => {
    const fast = line(10, 15)
    expect(cleanRoute(fast, T, T + 10 * S, 'run')).toHaveLength(1)
    expect(cleanRoute(fast, T, T + 10 * S, 'bike')).toHaveLength(11)
  })
})

describe('splits', () => {
  it('one per km, scaled to the watch distance, adding up to the distance and the duration', () => {
    // GPS says about 10.4 km, the watch says 10 km.
    const route = line(3600, 2.9)
    const d = buildDetails({ type: 'run', startedAt: T, endedAt: T + 60 * MIN, distanceMeters: 10_000, route })
    expect(d.splits).toHaveLength(10)
    expect(sum(d.splits!.map((s) => s.meters))).toBe(10_000)
    expect(sum(d.splits!.map((s) => s.seconds))).toBeCloseTo(3600, -1)
    for (const s of d.splits!) expect(s).toMatchObject({ meters: 1000, seconds: 360, pace: 360 })
    expect(d.splits!.map((s) => s.km)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it('ends with the partial km', () => {
    const samples = Array.from({ length: 2201 }, (_, i) => ({ at: T + i * S, mps: 2.5 }))
    const splits = splitsOf(fitTrack(trackFromSpeed(samples, T, T + 2200 * S), T, T + 2200 * S, 5500)!)
    expect(splits.map((s) => s.meters)).toEqual([1000, 1000, 1000, 1000, 1000, 500])
    expect(splits[5]).toMatchObject({ km: 6, seconds: 200, pace: 400 })
  })

  it('adds a rest under 10 m to the last km instead of a split with no meaning', () => {
    const samples = Array.from({ length: 2003 }, (_, i) => ({ at: T + i * S, mps: 2.5 }))
    const splits = splitsOf(fitTrack(trackFromSpeed(samples, T, T + 2002 * S), T, T + 2002 * S, 5005)!)
    expect(splits.map((s) => s.meters)).toEqual([1000, 1000, 1000, 1000, 1005])
    expect(sum(splits.map((s) => s.seconds))).toBe(2002)
  })

  it('a workout shorter than 1 km has one split', () => {
    const d = buildDetails({ type: 'walk', startedAt: T, endedAt: T + 400 * S, distanceMeters: 600, route: line(400, 1.5) })
    expect(d.splits).toEqual([{ km: 1, meters: 600, seconds: 400, pace: 667 }])
  })

  it('counts the time before the first GPS point in the first km', () => {
    const d = buildDetails({ type: 'run', startedAt: T, endedAt: T + 720 * S, distanceMeters: 2000, route: line(600, 3, T + 120 * S) })
    expect(d.splits!.map((s) => s.seconds)).toEqual([420, 300])
  })

  it('has the average heart rate of each km', () => {
    const heartRate = Array.from({ length: 721 }, (_, i) => ({ at: T + i * S, bpm: i < 360 ? 120 : 160 }))
    const d = buildDetails({ type: 'run', startedAt: T, endedAt: T + 720 * S, distanceMeters: 2000, route: line(720, 2.8), heartRate })
    expect(d.splits!.map((s) => s.bpm)).toEqual([120, 160])
    const none = buildDetails({ type: 'run', startedAt: T, endedAt: T + 720 * S, distanceMeters: 2000, route: line(720, 2.8) })
    expect(none.splits![0]).not.toHaveProperty('bpm')
  })

  it('uses the speed samples when there is no route', () => {
    const speed = Array.from({ length: 361 }, (_, i) => ({ at: T + i * 5 * S, mps: 3 }))
    const d = buildDetails({ type: 'run', startedAt: T, endedAt: T + 1800 * S, distanceMeters: 5000, speed })
    expect(d.splits).toHaveLength(5)
    expect(d.splits!.map((s) => s.seconds)).toEqual([360, 360, 360, 360, 360])
    expect(d).not.toHaveProperty('route')
  })

  it('uses its own distance when the workout has none', () => {
    const d = buildDetails({ type: 'run', startedAt: T, endedAt: T + 1000 * S, route: line(1000, 3) })
    expect(d.splits!.map((s) => s.meters)).toEqual([1000, 1000, 1004]) // the zigzag adds 4 m
  })

  it('has no splits from a single average speed sample', () => {
    const d = buildDetails({ type: 'run', startedAt: T, endedAt: T + 1800 * S, distanceMeters: 5000, speed: [{ at: T + 900 * S, mps: 2.8 }] })
    expect(d).toEqual({})
  })
})

describe('pace', () => {
  it('at most 200 smoothed points, null while stopped', () => {
    const speed = Array.from({ length: 3601 }, (_, i) => ({ at: T + i * S, mps: i >= 1200 && i < 1500 ? 0 : 2.5 + (i % 2) * 0.5 }))
    const pace = paceSeries(T, T + 3600 * S, { speed })!
    expect(pace.length).toBeLessThanOrEqual(200)
    expect(pace[0][0]).toBe(0)
    expect(pace[pace.length - 1][0]).toBe(3600)
    const at = (s: number) => pace.find(([t]) => t >= s)![1]
    expect(Math.abs(at(600)! - 364)).toBeLessThanOrEqual(1) // 1000 / 2.75: the zigzag is smoothed out
    expect(at(1350)).toBeNull()
  })

  it('comes from the route when there are no speed samples', () => {
    const d = buildDetails({ type: 'run', startedAt: T, endedAt: T + 1200 * S, distanceMeters: 4000, route: line(1200, 3) })
    expect(d.pace!.every(([, p]) => p === 300)).toBe(true)
  })

  it('short workouts get a point every 5 seconds', () => {
    const speed = Array.from({ length: 61 }, (_, i) => ({ at: T + i * S, mps: 3 }))
    expect(paceSeries(T, T + 60 * S, { speed })!.map(([t]) => t)).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60])
  })
})

describe('cadence, elevation and steps', () => {
  it('cadence is averaged into at most 200 buckets', () => {
    const samples = Array.from({ length: 3600 }, (_, i) => ({ at: T + i * S, spm: 160 + (i % 2) * 10 }))
    const c = cadenceSeries(samples, T, T + 3600 * S)!
    expect(c.length).toBeLessThanOrEqual(200)
    expect(c[0]).toEqual([0, 165])
    expect(cadenceSeries([{ at: T, spm: 0 }], T, T + S)).toBeUndefined()
  })

  it('takes the app elevation, else counts climbs past 3 m in the route', () => {
    const at = (alts: number[]) => alts.map((alt, i) => ({ at: T + i * S, lat: 45, lon: -73, alt }))
    expect(ascentOf(at([100, 101, 102, 101, 104, 110, 108, 111]))).toBe(10)
    expect(ascentOf(at([100, 102, 100, 102, 100]))).toBe(0)
    expect(ascentOf([{ at: T, lat: 45, lon: -73 }])).toBeUndefined()
    const route = line(600, 2.5)
    expect(buildDetails({ type: 'walk', startedAt: T, endedAt: T + 600 * S, route, elevationGainM: 42.4 }).elevationGainM).toBe(42)
    expect(buildDetails({ type: 'walk', startedAt: T, endedAt: T + 600 * S, route }).elevationGainM).toBeGreaterThan(15)
  })

  it('keeps steps, leaves zero and missing values out', () => {
    expect(buildDetails({ type: 'walk', startedAt: T, endedAt: T + 600 * S, steps: 812.4 })).toEqual({ steps: 812 })
    expect(buildDetails({ type: 'walk', startedAt: T, endedAt: T + 600 * S, steps: 0, elevationGainM: 0 })).toEqual({})
  })
})

describe('route for drawing', () => {
  it('a straight line keeps its two ends', () => {
    const pts = Array.from({ length: 1000 }, (_, i) => ({ at: T + i * S, lat: 45 + i * 3 / LAT_M, lon: -73 }))
    expect(simplifyRoute(pts, T)).toEqual([[0, 45, -73], [999, Math.round((45 + 2997 / LAT_M) * 1e5) / 1e5, -73]])
  })

  it('a winding route keeps at most 500 points, with its start and end', () => {
    const pts = Array.from({ length: 5000 }, (_, i) => ({ at: T + i * S, lat: 45 + Math.sin(i / 40) * 0.002, lon: -73 + i * 0.00003, alt: 51.6 }))
    const r = simplifyRoute(pts, T)
    expect(r.length).toBeLessThanOrEqual(500)
    expect(r.length).toBeGreaterThan(100)
    expect(r[0]).toEqual([0, 45, -73, 52])
    expect(r[r.length - 1][0]).toBe(4999)
  })

  it('a route that needs consent is marked until it can be read', () => {
    expect(buildDetails({ type: 'run', startedAt: T, endedAt: T + 60 * S, routeBlocked: true })).toEqual({ routeBlocked: true })
    expect(buildDetails({ type: 'run', startedAt: T, endedAt: T + 600 * S, routeBlocked: true, route: line(600, 3) })).not.toHaveProperty('routeBlocked')
  })
})

it('a 60-minute run with everything stays well under 100 KB', () => {
  const end = T + 60 * MIN
  const route = line(3600, 2.9).map((p, i) => ({ ...p, lon: p.lon + Math.sin(i / 50) * 0.001 }))
  const speed = Array.from({ length: 3601 }, (_, i) => ({ at: T + i * S, mps: 2.5 + Math.sin(i / 30) }))
  const heartRate = Array.from({ length: 3601 }, (_, i) => ({ at: T + i * S, bpm: 140 + (i % 20) }))
  const cadence = Array.from({ length: 3601 }, (_, i) => ({ at: T + i * S, spm: 165 + (i % 7) }))
  const details = buildDetails({ type: 'run', startedAt: T, endedAt: end, distanceMeters: 10_123, route, speed, heartRate, cadence, elevationGainM: 85, steps: 9800 })
  const row: ActivityRow = {
    id: 'hc-w1', type: 'run', startedAt: T, durationSeconds: 3600, distanceKm: 10.123, calories: 700, source: 'health-connect', externalId: 'w1',
    heartRate: summariseHeartRate(heartRate, T, end), details,
  }
  const bytes = new TextEncoder().encode(JSON.stringify(row)).length
  expect(details.route!.length).toBeLessThanOrEqual(500)
  expect(details.splits).toHaveLength(11)
  expect(bytes).toBeLessThan(40_000)
})
