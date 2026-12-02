import type { ActivityType, RoutePoint, Split, WorkoutDetails } from '../data/db'

/**
 * Pure detail rules: what Health Connect holds for one workout in, the compact `details` of the activity out.
 * No Android, React, Dexie or clock. Research: .scratch/kata-android/research-workout-details.md, section 4.
 *
 * Route
 * - Points are sorted by time. A point is dropped when it is outside the workout, has an invalid or 0,0
 *   position, an accuracy worse than 50 m, the time of the point before it, or would need more than
 *   10 m/s on foot (run, walk) or 30 m/s otherwise to reach from the last point kept.
 * - The stored route is simplified for drawing (Douglas-Peucker, tolerance doubled from 1 m until at most
 *   500 points are left; the first and last points are always kept). Degrees are kept to 5 decimals
 *   (about 1 m), altitude to the metre, time in seconds from the start.
 *
 * Distance over time ("track")
 * - From the route when it has one (haversine between consecutive points), else from the speed samples
 *   (trapezoids; a gap between samples counts for 30 s at most, so a pause in sampling adds nothing big).
 * - The track is scaled so that its total is the workout's distance (the watch's, or the distance the
 *   activity shows): GPS and integrated speed rarely match the watch, and splits must add up to what is shown.
 * - It starts at 0 m at the start of the workout and ends at the end, so the splits add up to the duration.
 *
 * Splits
 * - One per full kilometre: the time between two crossings, linearly interpolated between points.
 * - The rest is a last, shorter split. Less than 10 m is too short to give a pace: it is added to the
 *   kilometre before it (so that split reads, for example, 1004 m).
 * - `bpm` is the average heart rate of the samples inside the split, when there are any.
 *
 * Pace
 * - At most 200 points spread over the workout. Each is the average speed over 30 s around it (or over the
 *   spacing between points, when that is longer): from the speed samples when there are at least two,
 *   else from the track. Pace is 1000 / speed in s/km. Slower than 20 min/km is "stopped" (null).
 *
 * Cadence: the steps-per-minute samples averaged in at most 200 equal time buckets (10 s at least).
 *
 * Elevation gain: the source app's value; without one, the climbs in the route altitudes, counting a
 * rise only once it passes 3 m (GPS altitude is noisy). Steps: the source app's total.
 * Like every imported measure, a value that is missing, zero or not usable is left out.
 */

/** A route point as the bridge returns it. ms since epoch, degrees, metres. */
export interface Located {
  at: number
  lat: number
  lon: number
  alt?: number
  /** Horizontal accuracy, metres. */
  acc?: number
}

export interface DetailInput {
  type: ActivityType
  /** ms since epoch */
  startedAt: number
  endedAt: number
  /** The distance the activity shows, in metres: the splits add up to it. */
  distanceMeters?: number
  route?: readonly Located[]
  /** Health Connect has a route Kata was not allowed to read. */
  routeBlocked?: boolean
  speed?: readonly { at: number; mps: number }[]
  heartRate?: readonly { at: number; bpm: number }[]
  cadence?: readonly { at: number; spm: number }[]
  elevationGainM?: number
  steps?: number
}

/** Cumulative distance: ms since epoch, metres. */
export interface TrackPoint {
  t: number
  d: number
}

export const MAX_ROUTE_POINTS = 500
export const MAX_SERIES_POINTS = 200
const MAX_ACCURACY_M = 50
const FOOT_MAX_MPS = 10
const OTHER_MAX_MPS = 30
const SPEED_GAP_S = 30
const PACE_WINDOW_S = 30
const STOPPED_PACE = 1200
const ASCENT_STEP_M = 3
const MIN_PARTIAL_M = 10
const EARTH_M = 6_371_000

const finite = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n)
const positive = (n: number | undefined): n is number => finite(n) && n > 0
const rad = (deg: number) => (deg * Math.PI) / 180
const round5 = (n: number) => Math.round(n * 1e5) / 1e5

/** Metres between two positions on the earth. */
export function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** The usable points of a route, oldest first (rules in the header). */
export function cleanRoute(points: readonly Located[] | undefined, startedAt: number, endedAt: number, type: ActivityType): Located[] {
  const maxSpeed = type === 'run' || type === 'walk' ? FOOT_MAX_MPS : OTHER_MAX_MPS
  const valid = (points ?? [])
    .filter((p) => finite(p.at) && p.at >= startedAt && p.at <= endedAt)
    .filter((p) => finite(p.lat) && finite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && !(p.lat === 0 && p.lon === 0))
    .filter((p) => !finite(p.acc) || p.acc <= MAX_ACCURACY_M)
    .sort((a, b) => a.at - b.at)
  const kept: Located[] = []
  for (const p of valid) {
    const last = kept[kept.length - 1]
    if (last && p.at === last.at) continue
    if (last && haversine(last, p) / ((p.at - last.at) / 1000) > maxSpeed) continue
    kept.push(p)
  }
  return kept
}

export function trackFromRoute(route: readonly Located[]): TrackPoint[] {
  let d = 0
  return route.map((p, i) => {
    if (i > 0) d += haversine(route[i - 1], p)
    return { t: p.at, d }
  })
}

export function trackFromSpeed(samples: readonly { at: number; mps: number }[] | undefined, startedAt: number, endedAt: number): TrackPoint[] {
  const valid = speedSamples(samples, startedAt, endedAt)
  if (valid.length < 2) return []
  let d = 0
  return valid.map((s, i) => {
    if (i > 0) {
      const prev = valid[i - 1]
      d += ((prev.mps + s.mps) / 2) * Math.min((s.at - prev.at) / 1000, SPEED_GAP_S)
    }
    return { t: s.at, d }
  })
}

function speedSamples(samples: readonly { at: number; mps: number }[] | undefined, startedAt: number, endedAt: number) {
  const sorted = (samples ?? []).filter((s) => finite(s.at) && finite(s.mps) && s.mps >= 0 && s.at >= startedAt && s.at <= endedAt).sort((a, b) => a.at - b.at)
  return sorted.filter((s, i) => i === 0 || s.at !== sorted[i - 1].at)
}

/** The track from the start to the end of the workout, scaled to `total` metres. Undefined without distance. */
export function fitTrack(track: readonly TrackPoint[], startedAt: number, endedAt: number, total?: number): TrackPoint[] | undefined {
  const last = track[track.length - 1]
  if (track.length < 2 || !(last.d > 0)) return undefined
  const factor = positive(total) ? total / last.d : 1
  const out = track.map((p) => ({ t: p.t, d: (p.d - track[0].d) * factor }))
  if (out[0].t > startedAt) out.unshift({ t: startedAt, d: 0 })
  const end = out[out.length - 1]
  if (end.t < endedAt) out.push({ t: endedAt, d: end.d })
  return out
}

/** Distance at a time, interpolated; clamped to the ends. */
function distanceAt(track: readonly TrackPoint[], t: number): number {
  if (t <= track[0].t) return track[0].d
  for (let i = 1; i < track.length; i++) {
    const b = track[i]
    if (t <= b.t) {
      const a = track[i - 1]
      return b.t === a.t ? b.d : a.d + ((b.d - a.d) * (t - a.t)) / (b.t - a.t)
    }
  }
  return track[track.length - 1].d
}

/** Per-km splits of a fitted track (rules in the header). */
export function splitsOf(track: readonly TrackPoint[], heartRate?: readonly { at: number; bpm: number }[]): Split[] {
  if (track.length < 2) return []
  const total = track[track.length - 1].d
  const full = Math.floor(total / 1000 + 1e-9)
  // Crossing times of each whole kilometre.
  const bounds: number[] = [track[0].t]
  let i = 1
  for (let k = 1; k <= full; k++) {
    const target = k * 1000
    while (i < track.length - 1 && track[i].d < target) i++
    const a = track[i - 1]
    const b = track[i]
    bounds.push(b.d === a.d ? b.t : a.t + ((b.t - a.t) * (target - a.d)) / (b.d - a.d))
  }
  const rest = total - full * 1000
  const end = track[track.length - 1].t
  const meters: number[] = Array.from({ length: full }, () => 1000)
  if (rest >= MIN_PARTIAL_M || full === 0) {
    bounds.push(end)
    meters.push(rest)
  } else {
    bounds[bounds.length - 1] = end
    meters[meters.length - 1] += rest
  }
  const hr = (heartRate ?? []).filter((s) => finite(s.at) && positive(s.bpm))
  const out: Split[] = []
  for (let k = 0; k < meters.length; k++) {
    const m = Math.round(meters[k])
    if (m <= 0) continue
    const seconds = Math.round((bounds[k + 1] - bounds[k]) / 1000)
    const split: Split = { km: k + 1, meters: m, seconds, pace: Math.round(seconds / (m / 1000)) }
    const inside = hr.filter((s) => s.at >= bounds[k] && (s.at < bounds[k + 1] || (k === meters.length - 1 && s.at === bounds[k + 1])))
    if (inside.length) split.bpm = Math.round(inside.reduce((sum, s) => sum + s.bpm, 0) / inside.length)
    out.push(split)
  }
  return out
}

/** Seconds from the start of each chart point: at most MAX_SERIES_POINTS, spread evenly, at least `minStep` apart. */
function chartTimes(durationS: number, minStep: number): number[] {
  const n = Math.max(2, Math.min(MAX_SERIES_POINTS, Math.floor(durationS / minStep) + 1))
  return Array.from({ length: n }, (_, i) => Math.round((i * durationS) / (n - 1)))
}

/** Smoothed pace for a chart (rules in the header). Undefined when there is nothing to show. */
export function paceSeries(
  startedAt: number,
  endedAt: number,
  source: { speed?: readonly { at: number; mps: number }[]; track?: readonly TrackPoint[] },
): [number, number | null][] | undefined {
  const durationS = (endedAt - startedAt) / 1000
  if (!(durationS > 0)) return undefined
  const samples = speedSamples(source.speed, startedAt, endedAt)
  const track = source.track && source.track.length >= 2 ? source.track : undefined
  if (samples.length < 2 && !track) return undefined
  const times = chartTimes(durationS, 5)
  const half = (Math.max(PACE_WINDOW_S, durationS / (times.length - 1)) / 2) * 1000
  const series = times.map((s): [number, number | null] => {
    const t = startedAt + s * 1000
    let speed: number | undefined
    if (samples.length >= 2) {
      const near = samples.filter((x) => Math.abs(x.at - t) <= half)
      if (near.length) speed = near.reduce((sum, x) => sum + x.mps, 0) / near.length
    } else if (track) {
      const from = Math.max(startedAt, t - half)
      const to = Math.min(endedAt, t + half)
      if (to > from) speed = (distanceAt(track, to) - distanceAt(track, from)) / ((to - from) / 1000)
    }
    return [s, speed !== undefined && speed > 1000 / STOPPED_PACE ? Math.round(1000 / speed) : null]
  })
  return series.some(([, p]) => p !== null) ? series : undefined
}

/** Average steps per minute in equal buckets: [seconds from the start of the bucket, spm]. */
export function cadenceSeries(samples: readonly { at: number; spm: number }[] | undefined, startedAt: number, endedAt: number): [number, number][] | undefined {
  const durationS = (endedAt - startedAt) / 1000
  const valid = (samples ?? []).filter((s) => finite(s.at) && positive(s.spm) && s.at >= startedAt && s.at <= endedAt)
  if (!valid.length || !(durationS > 0)) return undefined
  const step = Math.max(10, Math.ceil(durationS / MAX_SERIES_POINTS))
  const buckets = new Map<number, { sum: number; n: number }>()
  for (const s of valid) {
    const key = Math.min(Math.floor((s.at - startedAt) / 1000 / step), Math.ceil(durationS / step) - 1) * step
    const b = buckets.get(key) ?? { sum: 0, n: 0 }
    buckets.set(key, { sum: b.sum + s.spm, n: b.n + 1 })
  }
  return [...buckets].sort((a, b) => a[0] - b[0]).map(([t, b]) => [t, Math.round(b.sum / b.n)])
}

/** Total climb in the route altitudes, rises counted once past 3 m. Undefined without two altitudes. */
export function ascentOf(route: readonly Located[]): number | undefined {
  const alts = route.map((p) => p.alt).filter(finite)
  if (alts.length < 2) return undefined
  let ref = alts[0]
  let gain = 0
  for (const a of alts) {
    if (a - ref >= ASCENT_STEP_M) {
      gain += a - ref
      ref = a
    } else if (ref - a >= ASCENT_STEP_M) ref = a
  }
  return Math.round(gain)
}

/** Douglas-Peucker on a flat projection, tolerance doubled until at most `max` points remain. */
export function simplifyRoute(route: readonly Located[], startedAt: number, max = MAX_ROUTE_POINTS): RoutePoint[] {
  if (!route.length) return []
  const lat0 = rad(route.reduce((s, p) => s + p.lat, 0) / route.length)
  const xy = route.map((p) => [rad(p.lon) * Math.cos(lat0) * EARTH_M, rad(p.lat) * EARTH_M] as const)
  const offset = (k: number, i: number, j: number) => {
    const [ax, ay] = xy[i]
    const [bx, by] = xy[j]
    const [px, py] = xy[k]
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    const u = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
    return Math.hypot(px - ax - u * dx, py - ay - u * dy)
  }
  let keep: boolean[] = route.map(() => true)
  for (let eps = 1; keep.filter(Boolean).length > max; eps *= 2) {
    keep = route.map((_, i) => i === 0 || i === route.length - 1)
    const stack: [number, number][] = [[0, route.length - 1]]
    while (stack.length) {
      const [i, j] = stack.pop()!
      let far = -1
      let farD = eps
      for (let k = i + 1; k < j; k++) {
        const d = offset(k, i, j)
        if (d > farD) {
          far = k
          farD = d
        }
      }
      if (far >= 0) {
        keep[far] = true
        stack.push([i, far], [far, j])
      }
    }
  }
  return route
    .filter((_, i) => keep[i])
    .map((p): RoutePoint => {
      const t = Math.round((p.at - startedAt) / 1000)
      return finite(p.alt) ? [t, round5(p.lat), round5(p.lon), Math.round(p.alt)] : [t, round5(p.lat), round5(p.lon)]
    })
}

/** Everything Kata keeps about a workout beyond its summary. An empty object when nothing was found. */
export function buildDetails(input: DetailInput): WorkoutDetails {
  const { startedAt, endedAt } = input
  const out: WorkoutDetails = {}
  const route = cleanRoute(input.route, startedAt, endedAt, input.type)
  const fromRoute = route.length >= 2 ? trackFromRoute(route) : []
  const base = fromRoute.length && fromRoute[fromRoute.length - 1].d > 0 ? fromRoute : trackFromSpeed(input.speed, startedAt, endedAt)
  const track = fitTrack(base, startedAt, endedAt, input.distanceMeters)

  if (route.length >= 2) out.route = simplifyRoute(route, startedAt)
  if (track) {
    const splits = splitsOf(track, input.heartRate)
    if (splits.length) out.splits = splits
  }
  const pace = paceSeries(startedAt, endedAt, { speed: input.speed, track })
  if (pace) out.pace = pace
  const cadence = cadenceSeries(input.cadence, startedAt, endedAt)
  if (cadence) out.cadence = cadence
  const gain = positive(input.elevationGainM) ? Math.round(input.elevationGainM) : ascentOf(route)
  if (positive(gain)) out.elevationGainM = gain
  if (positive(input.steps)) out.steps = Math.round(input.steps)
  if (input.routeBlocked && !out.route) out.routeBlocked = true
  return out
}
