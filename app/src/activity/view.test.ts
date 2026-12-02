import { describe, expect, it } from 'vitest'
import type { RoutePoint } from '../data/db'
import { availableTabs, averageCadence, linePath, pickTab, projectRoute, readHeartRate, scaleBar, sourceLine, splitRows, timeAxis } from './view'

const hr = { avgBpm: 148, maxBpm: 171, series: [[0, 120], [600, 150], [1200, 160]] as [number, number][] }
const route: RoutePoint[] = [[0, 45.5, -73.6], [60, 45.501, -73.6], [120, 45.501, -73.598], [180, 45.5, -73.598]]

describe('availableTabs', () => {
  it('is Summary alone without details or heart rate', () => {
    expect(availableTabs({})).toEqual(['summary'])
    expect(availableTabs({ details: {} })).toEqual(['summary'])
  })
  it('adds a tab only for the data that is there', () => {
    expect(availableTabs({ heartRate: hr })).toEqual(['summary', 'heart'])
    expect(availableTabs({ details: { splits: [{ km: 1, meters: 1000, seconds: 360, pace: 360 }] } })).toEqual(['summary', 'splits'])
    expect(availableTabs({ details: { route } })).toEqual(['summary', 'route'])
    expect(availableTabs({ heartRate: hr, details: { route, pace: [[0, 360], [60, 350]] } })).toEqual(['summary', 'splits', 'heart', 'route'])
  })
  it('needs a curve for Heart and two points for Route', () => {
    expect(availableTabs({ heartRate: { avgBpm: 140, maxBpm: 150, series: [] }, details: { route: [route[0]] } })).toEqual(['summary'])
  })
})

describe('pickTab', () => {
  it('falls back to Summary for a missing or unknown tab', () => {
    expect(pickTab('route', ['summary', 'route'])).toBe('route')
    expect(pickTab('heart', ['summary', 'route'])).toBe('summary')
    expect(pickTab(null, ['summary'])).toBe('summary')
  })
})

describe('readHeartRate and sourceLine', () => {
  it('reads the imported shape and ignores others', () => {
    expect(readHeartRate(hr)).toEqual(hr)
    expect(readHeartRate({ bpm: 140 })).toBeUndefined()
    expect(readHeartRate(undefined)).toBeUndefined()
  })
  it('names where the activity came from', () => {
    expect(sourceLine({ source: 'manual' })).toBe('Logged by you')
    expect(sourceLine({ source: 'health-connect' })).toBe('From your watch · via Health Connect')
  })
  it('averages the cadence', () => {
    expect(averageCadence({ cadence: [[0, 160], [10, 170], [20, 0]] })).toBe(165)
    expect(averageCadence({})).toBeUndefined()
  })
})

describe('splitRows', () => {
  it('highlights the fastest full km and labels the partial last one', () => {
    const rows = splitRows([
      { km: 1, meters: 1000, seconds: 368, pace: 368 },
      { km: 2, meters: 1000, seconds: 349, pace: 349 },
      { km: 3, meters: 240, seconds: 70, pace: 290 },
    ])
    expect(rows.map((r) => r.label)).toEqual(['1', '2', '0.24'])
    expect(rows.map((r) => r.fastest)).toEqual([false, true, false])
    expect(rows[1].bar).toBe(1)
    expect(rows[0].bar).toBeLessThan(1)
  })
})

describe('linePath', () => {
  it('spans the box, high values at the top', () => {
    expect(linePath([[0, 100], [10, 200]], { width: 100, height: 50, pad: 0 })).toBe('M0 50 L100 0')
  })
  it('inverts for pace', () => {
    expect(linePath([[0, 300], [10, 400]], { width: 100, height: 50, pad: 0 }, { invert: true })).toBe('M0 0 L100 50')
  })
  it('uses the given time span', () => {
    expect(linePath([[0, 1], [5, 2]], { width: 100, height: 10, pad: 0 }, { xMax: 10 })).toBe('M0 10 L50 0')
  })
  it('keeps a small wobble small with a minimum span', () => {
    expect(linePath([[0, 100], [10, 110]], { width: 100, height: 100, pad: 0 }, { minSpan: 40 })).toBe('M0 62.5 L100 37.5')
  })
  it('is empty with fewer than two points', () => {
    expect(linePath([[0, 1]], { width: 100, height: 10 })).toBe('')
  })
  it('labels the time axis', () => {
    expect(timeAxis(1864)).toEqual(['0', '16 min', '31 min'])
  })
})

describe('projectRoute and scaleBar', () => {
  it('keeps north up and the east-west scale by cos(latitude)', () => {
    const p = projectRoute(route, { width: 200, height: 200, pad: 0 })!
    // 0.001° lat = 111 m north; 0.002° lon at 45.5° = 156 m east: wider than tall, fitted to the width.
    const pts = p.points.split(' ').map((s) => s.split(',').map(Number))
    expect(pts[0][1]).toBeGreaterThan(pts[1][1]) // the second point is north: higher on screen
    expect(pts[2][0]).toBeGreaterThan(pts[1][0]) // then east: to the right
    expect(Math.max(...pts.map((q) => q[0])) - Math.min(...pts.map((q) => q[0]))).toBeCloseTo(200, 0)
    const height = Math.max(...pts.map((q) => q[1])) - Math.min(...pts.map((q) => q[1]))
    expect(height / 200).toBeCloseTo(111.32 / (0.002 * Math.cos((45.5005 * Math.PI) / 180) * 111320), 2)
    expect(p.metersPerUnit).toBeCloseTo(156.1 / 200, 2)
    expect(p.start).toEqual(pts[0])
    expect(p.end).toEqual(pts[3])
  })
  it('needs two points', () => {
    expect(projectRoute([route[0]], { width: 10, height: 10 })).toBeUndefined()
  })
  it('picks a round length that fits', () => {
    expect(scaleBar(10, 80)).toEqual({ units: 50, label: '500 m' })
    expect(scaleBar(30, 80)).toEqual({ units: 66.7, label: '2 km' })
    expect(scaleBar(1, 80)).toEqual({ units: 50, label: '50 m' })
  })
})
