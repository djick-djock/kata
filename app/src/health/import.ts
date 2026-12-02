import type { ActivityRow, ActivityType, SessionRow, WorkoutDetails } from '../data/db'
import { buildDetails, type DetailInput } from './details'

/**
 * Pure import rules: Health Connect workouts plus what Kata already holds in, rows to write out.
 * The rules are in .scratch/kata-android/spec.md ("Import rules"). No Android, React, Dexie or clock.
 */

export const HEALTH_SOURCE = 'health-connect'
const DAY = 86_400_000
/** Two records from one app, same type, starting this close are one workout written twice. */
const REWRITE_WINDOW_MS = 60_000
const SERIES_STEP_SECONDS = 10
const OVERLAP = 0.5

/** A workout as the Health Connect bridge returns it. Measures that do not exist are left out. */
export interface Workout {
  /** Health Connect record id. */
  id: string
  /** Package name of the app that wrote it. */
  sourceApp: string
  /** Lower-case Health Connect type name, e.g. 'running_treadmill'. */
  exerciseType: string
  title?: string
  /** ms since epoch */
  startedAt: number
  endedAt: number
  distanceMeters?: number
  caloriesKcal?: number
  heartRate?: { at: number; bpm: number }[]
  /** Route, speed, cadence, steps and elevation, when they were read. Present (even empty) means "read". */
  detail?: WorkoutDetail
}

/** The detail samples of a workout, as the bridge gives them (see details.ts). */
export type WorkoutDetail = Omit<DetailInput, 'type' | 'startedAt' | 'endedAt' | 'distanceMeters' | 'heartRate'>

/** What an imported activity stores in `heartRate`. */
export interface HeartRateData {
  avgBpm: number
  maxBpm: number
  /** [seconds from the start, bpm], at most one point per 10 seconds. */
  series: [number, number][]
}

/** Remembers a handled workout, so a deleted or edited activity is never imported again, even if rewritten under a new id. */
export interface HandledWorkout {
  id: string
  sourceApp: string
  type: ActivityType
  startedAt: number
  /** 'session': not imported, because a Kata session covers it. */
  outcome: 'imported' | 'merged' | 'rewritten' | 'session'
}

export interface ImportPlan {
  /** Activities to add or replace, by id. */
  activities: ActivityRow[]
  /** New ledger entries. */
  handled: HandledWorkout[]
}

const TYPES: Record<string, ActivityType> = {
  running: 'run',
  running_treadmill: 'run',
  walking: 'walk',
  hiking: 'walk',
  biking: 'bike',
  biking_stationary: 'bike',
  swimming_pool: 'swim',
  swimming_open_water: 'swim',
}

export const activityTypeOf = (exerciseType: string): ActivityType => (Object.hasOwn(TYPES, exerciseType) ? TYPES[exerciseType] : 'other')

const positive = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n) && n > 0

/** "strength_training" to "Strength training". */
function typeLabel(exerciseType: string): string {
  const s = exerciseType.replace(/_/g, ' ').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Undefined when no usable sample falls inside the workout. */
export function summariseHeartRate(samples: readonly { at: number; bpm: number }[] | undefined, startedAt: number, endedAt: number): HeartRateData | undefined {
  const valid = (samples ?? []).filter((s) => positive(s.bpm) && s.at >= startedAt && s.at <= endedAt)
  if (!valid.length) return undefined
  const buckets = new Map<number, { sum: number; n: number }>()
  let sum = 0
  let max = 0
  for (const s of valid) {
    sum += s.bpm
    max = Math.max(max, s.bpm)
    const key = Math.floor((s.at - startedAt) / 1000 / SERIES_STEP_SECONDS) * SERIES_STEP_SECONDS
    const b = buckets.get(key) ?? { sum: 0, n: 0 }
    buckets.set(key, { sum: b.sum + s.bpm, n: b.n + 1 })
  }
  return {
    avgBpm: Math.round(sum / valid.length),
    maxBpm: Math.round(max),
    series: [...buckets].sort((a, b) => a[0] - b[0]).map(([t, b]) => [t, Math.round(b.sum / b.n)]),
  }
}

/** The optional measures, with missing or zero values left out. */
function measuresOf(w: Workout): Pick<ActivityRow, 'distanceKm' | 'calories' | 'heartRate'> {
  const out: Pick<ActivityRow, 'distanceKm' | 'calories' | 'heartRate'> = {}
  if (positive(w.distanceMeters)) out.distanceKm = Math.round(w.distanceMeters) / 1000
  if (positive(w.caloriesKcal)) out.calories = Math.round(w.caloriesKcal)
  const hr = summariseHeartRate(w.heartRate, w.startedAt, w.endedAt)
  if (hr) out.heartRate = hr
  return out
}

/**
 * The activity's `details`, undefined when the detail data was not read. Splits add up to the distance the
 * activity shows (`distanceKm`), else to the workout's own.
 */
export function detailsOf(w: Workout, type: ActivityType, distanceKm?: number): WorkoutDetails | undefined {
  if (!w.detail) return undefined
  const distanceMeters = distanceKm !== undefined ? distanceKm * 1000 : w.distanceMeters
  return buildDetails({ ...w.detail, type, startedAt: w.startedAt, endedAt: w.endedAt, distanceMeters, heartRate: w.heartRate })
}

/**
 * The imported activity that should get the details of this workout: imported from Health Connect (never a
 * manual one, even with an id), the same id and start (a reused id at another time is another workout),
 * and no details yet, or a route that was blocked and can be read now.
 */
export function needsDetails(w: Pick<Workout, 'id' | 'startedAt'>, activities: readonly ActivityRow[], canReadRoutes: boolean): ActivityRow | undefined {
  return activities.find((a) =>
    a.source === HEALTH_SOURCE && a.externalId === w.id && Math.abs(a.startedAt - w.startedAt) <= REWRITE_WINDOW_MS &&
    (a.details === undefined || (a.details.routeBlocked === true && canReadRoutes)))
}

/** Share of the workout (0..1) that an interval covers. */
function coverage(w: Pick<Workout, 'startedAt' | 'endedAt'>, from: number, to: number): number {
  return Math.max(0, Math.min(w.endedAt, to) - Math.max(w.startedAt, from)) / (w.endedAt - w.startedAt)
}

/**
 * Whether Kata already holds this workout. The id alone is not enough: Gadgetbridge makes it from a number it
 * starts again when the watch is paired again, so a new workout can carry the id of an old one.
 * Same id and the times still meet: the same workout, possibly edited. Same id at another time: another workout.
 */
export function isKnown(w: Pick<Workout, 'id' | 'startedAt' | 'endedAt'>, existing: { activities: readonly ActivityRow[]; handled: readonly HandledWorkout[] }): boolean {
  if (existing.handled.some((h) => h.id === w.id && h.startedAt >= w.startedAt - REWRITE_WINDOW_MS && h.startedAt <= w.endedAt)) return true
  // Activities can hold an id the ledger does not: for example after restoring an edited backup.
  return existing.activities.some((a) => a.source === HEALTH_SOURCE && a.externalId === w.id && coverage(w, a.startedAt, a.startedAt + a.durationSeconds * 1000) > 0)
}

export function planImport(
  workouts: readonly Workout[],
  existing: { activities: readonly ActivityRow[]; sessions: readonly SessionRow[]; handled: readonly HandledWorkout[] },
): ImportPlan {
  const ledger = [...existing.handled]
  const current = new Map(existing.activities.map((a) => [a.id, a]))
  const changed = new Map<string, ActivityRow>()
  const added: HandledWorkout[] = []
  // A session without a completed step is not an active day, so it must not hide the workout.
  const sessions = existing.sessions.filter((s) => s.stepsDone > 0)

  for (const w of [...workouts].sort((a, b) => a.startedAt - b.startedAt)) {
    if (!w.id || !Number.isFinite(w.startedAt) || !(w.endedAt - w.startedAt >= 1000)) continue
    if (isKnown(w, { activities: [...current.values()], handled: ledger })) continue
    const type = activityTypeOf(w.exerciseType)
    const done = (outcome: HandledWorkout['outcome']) => {
      const entry: HandledWorkout = { id: w.id, sourceApp: w.sourceApp, type, startedAt: w.startedAt, outcome }
      ledger.push(entry)
      added.push(entry)
    }
    const put = (row: ActivityRow) => {
      current.set(row.id, row)
      changed.set(row.id, row)
    }

    if (ledger.some((h) => h.sourceApp === w.sourceApp && h.type === type && Math.abs(h.startedAt - w.startedAt) <= REWRITE_WINDOW_MS)) {
      done('rewritten')
      continue
    }

    const manual = [...current.values()]
      .filter((a) => a.source === 'manual' && !a.externalId && a.type === type)
      .map((a) => ({ a, share: coverage(w, a.startedAt, a.startedAt + a.durationSeconds * 1000) }))
      .filter((m) => m.share >= OVERLAP)
      .sort((x, y) => y.share - x.share)[0]?.a
    if (manual) {
      const filled: ActivityRow = { ...manual, externalId: w.id }
      const m = measuresOf(w)
      filled.distanceKm ??= m.distanceKm
      filled.calories ??= m.calories
      filled.heartRate ??= m.heartRate
      filled.details ??= detailsOf(w, type, filled.distanceKm)
      for (const k of ['distanceKm', 'calories', 'heartRate', 'details'] as const) if (filled[k] === undefined) delete filled[k]
      put(filled)
      done('merged')
      continue
    }

    if (sessions.some((s) => coverage(w, s.startedAt, s.finishedAt) >= OVERLAP)) {
      done('session')
      continue
    }

    const row: ActivityRow = {
      // A reused id must not replace the activity imported under it before.
      id: current.has(`hc-${w.id}`) ? `hc-${w.id}-${w.startedAt}` : `hc-${w.id}`,
      type,
      startedAt: w.startedAt,
      durationSeconds: Math.round((w.endedAt - w.startedAt) / 1000),
      source: HEALTH_SOURCE,
      externalId: w.id,
      ...measuresOf(w),
    }
    const details = detailsOf(w, type, row.distanceKm)
    if (details) row.details = details
    if (type === 'other') {
      const name = w.title?.trim() || typeLabel(w.exerciseType)
      if (name) row.notes = name
    }
    put(row)
    done('imported')
  }
  return { activities: [...changed.values()], handled: added }
}

/**
 * Start of the period to read. Thirty days back, or further when the last sync is older, because a
 * watch can sync late and reading again changes nothing. Never before `notBefore` (a source app chosen later).
 */
export function readFrom(now: number, lastSync: number | null, notBefore = 0): number {
  const from = now - 30 * DAY
  return Math.max(notBefore, lastSync === null ? from : Math.min(from, lastSync - 2 * DAY))
}
