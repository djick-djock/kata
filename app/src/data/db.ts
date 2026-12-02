import Dexie, { type EntityTable } from 'dexie'
import type { KataRoutine } from './routine-types'

/** Key/value settings row. Later tickets add routines, sessions etc. as new versions. */
export interface SettingRow {
  key: string
  value: unknown
}

/** Per-user personal addition to a catalog exercise (the catalog itself is never stored). */
export interface ExerciseLinkRow {
  exerciseId: string
  url: string
}

/** How a session felt, asked on the completion screen (optional). */
export type Feel = 'easy' | 'good' | 'hard'

/** A finished or early-stopped session. Full detail is kept; the history slice derives every stat from these rows. */
export interface SessionRow {
  id: string
  /** ms since epoch; days are grouped in local time from this. */
  startedAt: number
  finishedAt: number
  routineId?: string
  /** Snapshot, so history still reads right after the routine is renamed or deleted. */
  routineName: string
  category: string
  mode: 'play-all' | 'step-by-step'
  /** Active seconds (pauses excluded). */
  durationSeconds: number
  stepsDone: number
  stepsTotal: number
  roundsDone: number
  roundsTotal: number
  /** 0..100 */
  percent: number
  /** false = stopped early (partial). */
  completed: boolean
  feel?: Feel
}

export type ActivityType = 'run' | 'walk' | 'bike' | 'swim' | 'other'

/** [seconds from the start, latitude, longitude] or with altitude in metres; degrees to 5 decimals (about 1 m). */
export type RoutePoint = [number, number, number] | [number, number, number, number]

/** One kilometre of a workout. The last one can be shorter (`meters` below 1000). */
export interface Split {
  /** 1 for the first kilometre. */
  km: number
  meters: number
  seconds: number
  /** Seconds per km. */
  pace: number
  /** Average heart rate in this split, when there are samples. */
  bpm?: number
}

/**
 * Detail data of an imported workout, computed by src/health/details.ts. Every field is optional:
 * a watch without GPS has no route, an app that only writes totals has no series.
 * An empty object means "read, nothing found", so the next sync does not read it again.
 */
export interface WorkoutDetails {
  /** Simplified for drawing, at most 500 points, start and end kept. */
  route?: RoutePoint[]
  splits?: Split[]
  /** [seconds from the start, seconds per km or null while stopped], smoothed, at most 200 points. */
  pace?: [number, number | null][]
  /** [seconds from the start, steps per minute], at most 200 points. */
  cadence?: [number, number][]
  elevationGainM?: number
  steps?: number
  /** Health Connect has a route Kata was not allowed to read. A sync fills it once routes are allowed. */
  routeBlocked?: true
}

/** An activity done outside Kata. Pace is derived (see data/activities.ts), never stored. */
export interface ActivityRow {
  id: string
  type: ActivityType
  /** ms since epoch; days are grouped in local time from this. */
  startedAt: number
  durationSeconds: number
  /** Kilometres. Absent when not entered. */
  distanceKm?: number
  /** Kilocalories, from an import. */
  calories?: number
  feel?: Feel
  notes?: string
  /** Where it came from: 'manual' now; later imports use e.g. 'gpx' or 'strava'. */
  source: string
  /** Identifier in the source system, to detect duplicate imports. */
  externalId?: string
  /** Reserved for a later file import (GPX); unused. Health Connect routes are in `details.route`. */
  route?: unknown
  /** Imported heart rate: { avgBpm, maxBpm, series } (src/health/import.ts). Older rows may hold another shape. */
  heartRate?: unknown
  /** Imported detail data (route, splits, pace...). Optional and not indexed, so no schema version was needed. */
  details?: WorkoutDetails
}

/** LEGACY: the removed owner drawing import stored rows here. Nothing reads or writes the table any more; it stays declared so existing databases open and old backups containing it still import. */
export interface UserDrawingRow {
  key: string
  svg: string
  updatedAt: number
}

/** Routine as stored. `pinned` is a number because booleans are not indexable. */
export type RoutineRow = Omit<KataRoutine, 'pinned'> & { pinned: 0 | 1 }

export class KataDB extends Dexie {
  settings!: EntityTable<SettingRow, 'key'>
  exerciseLinks!: EntityTable<ExerciseLinkRow, 'exerciseId'>
  routines!: EntityTable<RoutineRow, 'id'>
  sessions!: EntityTable<SessionRow, 'id'>
  activities!: EntityTable<ActivityRow, 'id'>
  /** Legacy, unused (see UserDrawingRow). Do not drop: schema changes and old backups depend on it. */
  userDrawings!: EntityTable<UserDrawingRow, 'key'>

  constructor(name = 'kata') {
    super(name)
    this.version(1).stores({ settings: 'key' })
    this.version(2).stores({ exerciseLinks: 'exerciseId' })
    this.version(3).stores({ routines: 'id, pinned, updatedAt' })
    this.version(4).stores({ sessions: 'id, startedAt, routineId, [routineId+startedAt]' })
    this.version(5).stores({ activities: 'id, startedAt, externalId' })
    this.version(6).stores({ userDrawings: 'key' })
  }
}

export const db = new KataDB()
