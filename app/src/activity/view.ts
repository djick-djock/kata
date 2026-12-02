import type { ActivityRow, RoutePoint, Split, WorkoutDetails } from '../data/db'

/**
 * Pure rules of the workout details screen (ticket 10): which tabs show, the chart paths, the route
 * projection and its scale bar. Shared by both builds; no React, Dexie or platform code.
 */

export type DetailTab = 'summary' | 'splits' | 'heart' | 'route'

export const TAB_LABELS: Record<DetailTab, string> = { summary: 'Summary', splits: 'Splits', heart: 'Heart', route: 'Route' }

/** What an imported activity keeps in `heartRate` (see src/health/import.ts). */
export interface HeartRateView {
  avgBpm: number
  maxBpm: number
  /** [seconds from the start, bpm] */
  series: [number, number][]
}

/** True for an activity that came from an import (the watch), false for one logged by hand. */
export const isImported = (a: Pick<ActivityRow, 'source'>): boolean => a.source !== 'manual'

/** "From your watch · via Health Connect", "Logged by you", or a plain import line for any other source. */
export function sourceLine(a: Pick<ActivityRow, 'source'>): string {
  if (!isImported(a)) return 'Logged by you'
  if (a.source === 'health-connect') return 'From your watch · via Health Connect'
  return 'Imported'
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

/** The heart rate of a row, when it has the imported shape and a usable average; older shapes read as none. */
export function readHeartRate(value: unknown): HeartRateView | undefined {
  if (!value || typeof value !== 'object') return undefined
  const v = value as Record<string, unknown>
  if (!finite(v.avgBpm) || v.avgBpm <= 0) return undefined
  const series = Array.isArray(v.series)
    ? (v.series as unknown[]).filter((p): p is [number, number] => Array.isArray(p) && finite(p[0]) && finite(p[1]))
    : []
  return { avgBpm: v.avgBpm, maxBpm: finite(v.maxBpm) ? v.maxBpm : v.avgBpm, series }
}

/** Tabs in order, each only when it has something to show. Summary is always there. */
export function availableTabs(a: Pick<ActivityRow, 'heartRate' | 'details'>): DetailTab[] {
  const tabs: DetailTab[] = ['summary']
  const d = a.details
  if ((d?.splits?.length ?? 0) > 0 || paceSeries(d).length >= 2) tabs.push('splits')
  const hr = readHeartRate(a.heartRate)
  if (hr && hr.series.length >= 2) tabs.push('heart')
  if ((d?.route?.length ?? 0) >= 2) tabs.push('route')
  return tabs
}

/** The tab named in the URL when it is offered, else Summary. */
export function pickTab(param: string | null, tabs: readonly DetailTab[]): DetailTab {
  return tabs.includes(param as DetailTab) ? (param as DetailTab) : 'summary'
}

/** Pace points with a value (stopped moments dropped). */
export function paceSeries(d: WorkoutDetails | undefined): [number, number][] {
  return (d?.pace ?? []).filter((p): p is [number, number] => p[1] !== null && finite(p[1]))
}

/** Average steps per minute over the cadence samples above zero; undefined without any. */
export function averageCadence(d: WorkoutDetails | undefined): number | undefined {
  const v = (d?.cadence ?? []).map((p) => p[1]).filter((n) => finite(n) && n > 0)
  return v.length ? Math.round(v.reduce((s, n) => s + n, 0) / v.length) : undefined
}

// ---------- Splits ----------

export interface SplitRow {
  /** "1", or "0.24" for a partial last split. */
  label: string
  pace: number
  bpm?: number
  /** 0..1 of the bar: faster is longer. */
  bar: number
  fastest: boolean
}

/** Table rows: the fastest full kilometre highlighted, the partial last one labelled with its distance. */
export function splitRows(splits: readonly Split[]): SplitRow[] {
  if (splits.length === 0) return []
  const full = splits.filter((s) => s.meters >= 1000)
  const pool = full.length > 0 ? full : splits
  const fastest = Math.min(...pool.map((s) => s.pace))
  const slowest = Math.max(...splits.map((s) => s.pace))
  let marked = false
  return splits.map((s) => {
    const partial = s.meters < 1000
    const isFastest = !marked && pool.includes(s) && s.pace === fastest
    if (isFastest) marked = true
    // Faster is longer, over the range of this run: the slowest still shows a quarter bar, so every row reads.
    const bar = slowest === fastest ? 1 : Math.round(Math.min(1, 0.25 + (0.75 * (slowest - s.pace)) / (slowest - fastest)) * 100) / 100
    return { label: partial ? String(Math.round(s.meters / 10) / 100) : String(s.km), pace: s.pace, bpm: s.bpm, bar, fastest: isFastest }
  })
}

// ---------- Charts ----------

export interface Box { width: number; height: number; pad?: number }

/**
 * SVG path of a line chart: x is time over [0, xMax], y between the min and max of the values (at least
 * `minSpan` apart). `invert` puts small values at the top (pace: faster is higher).
 */
export function linePath(points: readonly [number, number][], box: Box, opts: { xMax?: number; invert?: boolean; minSpan?: number } = {}): string {
  if (points.length < 2) return ''
  const pad = box.pad ?? 2
  const xMax = opts.xMax ?? points[points.length - 1][0]
  const { lo, span } = yRange(points, opts.minSpan)
  const w = box.width - pad * 2
  const h = box.height - pad * 2
  const r = (n: number) => Math.round(n * 10) / 10
  return points.map(([t, v], i) => {
    const x = pad + (xMax > 0 ? (t / xMax) * w : 0)
    const k = (v - lo) / span
    const y = pad + (opts.invert ? k : 1 - k) * h
    return `${i === 0 ? 'M' : 'L'}${r(x)} ${r(y)}`
  }).join(' ')
}

/** The y range of a chart: min to max, widened around its middle to `minSpan` so small wobbles stay small. */
function yRange(points: readonly [number, number][], minSpan = 0): { lo: number; span: number } {
  const ys = points.map((p) => p[1])
  const min = Math.min(...ys)
  const max = Math.max(...ys)
  const span = Math.max(max - min, minSpan) || 1
  return { lo: (min + max) / 2 - span / 2, span }
}

/** Y of a value in the same frame as linePath (for a reference line such as the average). */
export function lineY(value: number, points: readonly [number, number][], box: Box, minSpan?: number): number {
  const pad = box.pad ?? 2
  const { lo, span } = yRange(points, minSpan)
  return Math.round((pad + (1 - (value - lo) / span) * (box.height - pad * 2)) * 10) / 10
}

/** Axis labels for a chart over `seconds`: "0", the middle and the end, in minutes. */
export function timeAxis(seconds: number): [string, string, string] {
  const m = (s: number) => `${Math.round(s / 60)} min`
  return ['0', m(seconds / 2), m(seconds)]
}

// ---------- Route ----------

export interface ProjectedRoute {
  /** SVG points "x,y x,y ..." */
  points: string
  start: [number, number]
  end: [number, number]
  /** Metres per SVG unit. */
  metersPerUnit: number
}

const EARTH_M_PER_DEG = 111_320

/**
 * Equirectangular projection scaled by cos(mean latitude), fitted (aspect kept) and centred in the box.
 * North is up. Undefined with fewer than two points.
 */
export function projectRoute(route: readonly RoutePoint[], box: Box): ProjectedRoute | undefined {
  if (route.length < 2) return undefined
  const pad = box.pad ?? 16
  const lat0 = route.reduce((s, p) => s + p[1], 0) / route.length
  const k = Math.cos((lat0 * Math.PI) / 180)
  // Metres east and north of the first point.
  const xy = route.map((p) => [(p[2] - route[0][2]) * k * EARTH_M_PER_DEG, (p[1] - route[0][1]) * EARTH_M_PER_DEG] as const)
  const xs = xy.map((p) => p[0])
  const ys = xy.map((p) => p[1])
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const spanX = Math.max(maxX - minX, 1)
  const spanY = Math.max(maxY - minY, 1)
  const w = box.width - pad * 2
  const h = box.height - pad * 2
  const scale = Math.min(w / spanX, h / spanY)
  const offX = pad + (w - spanX * scale) / 2
  const offY = pad + (h - spanY * scale) / 2
  const r = (n: number) => Math.round(n * 10) / 10
  const at = ([x, y]: readonly [number, number]): [number, number] => [r(offX + (x - minX) * scale), r(offY + (maxY - y) * scale)]
  const pts = xy.map(at)
  return { points: pts.map((p) => `${p[0]},${p[1]}`).join(' '), start: pts[0], end: pts[pts.length - 1], metersPerUnit: 1 / scale }
}

/** Height over width of the projected route (1 for a single point), to size its drawing. */
export function routeAspect(route: readonly RoutePoint[]): number {
  const p = projectRoute(route, { width: 1000, height: 1000, pad: 0 })
  if (!p) return 1
  const pts = p.points.split(' ').map((q) => q.split(',').map(Number))
  const w = Math.max(...pts.map((q) => q[0])) - Math.min(...pts.map((q) => q[0]))
  const h = Math.max(...pts.map((q) => q[1])) - Math.min(...pts.map((q) => q[1]))
  return w > 0 ? h / w : 1
}

/** A round scale-bar length (1, 2 or 5 × 10^n metres) no longer than `maxUnits` on screen, with its label. */
export function scaleBar(metersPerUnit: number, maxUnits: number): { units: number; label: string } {
  const maxM = metersPerUnit * maxUnits
  const p = 10 ** Math.floor(Math.log10(Math.max(maxM, 1)))
  const m = [5, 2, 1].map((f) => f * p).find((v) => v <= maxM) ?? p
  return { units: Math.round((m / metersPerUnit) * 10) / 10, label: m >= 1000 ? `${m / 1000} km` : `${m} m` }
}

// ---------- Header ----------

const clock = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`

/** "Tue 1 Dec · 7:15 – 7:46", in local time. */
export function timeRange(startedAt: number, durationSeconds: number): string {
  const a = new Date(startedAt)
  const b = new Date(startedAt + durationSeconds * 1000)
  const day = a.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  return `${day} · ${clock(a)} – ${clock(b)}`
}
