import { registerPlugin } from '@capacitor/core'
import type { Located } from './details'
import type { Workout } from './import'

/**
 * Access Kata can have. Only 'exercise' is needed; the others add detail. 'route' is only given in
 * Health Connect's settings (exercise routes, "Always allow") or its per-workout dialog, never by requestAccess.
 */
export type Access =
  | 'exercise' | 'distance' | 'activeCalories' | 'totalCalories' | 'heartRate'
  | 'speed' | 'steps' | 'cadence' | 'elevation' | 'route'

export interface HealthStatus {
  availability: 'available' | 'update' | 'unavailable'
  granted: Access[]
}

export interface SourceApp {
  /** Package name. */
  app: string
  label: string
}

/** A workout before its measures are read. */
export type WorkoutSummary = Omit<Workout, 'distanceMeters' | 'caloriesKcal' | 'heartRate' | 'detail'> & { modifiedAt: number }
/** A quantity an app recorded over an interval (ms since epoch). */
export interface Span {
  from: number
  to: number
  value: number
}

/** What the source app recorded during a workout. A measure without access is left out. */
export interface RawMeasures {
  /** metres */
  distance?: Span[]
  /** kcal */
  activeCalories?: Span[]
  /** kcal, resting energy included */
  totalCalories?: Span[]
  heartRate?: { at: number; bpm: number }[]
  /** metres per second */
  speed?: { at: number; mps: number }[]
  /** steps per minute */
  cadence?: { at: number; spm: number }[]
  steps?: Span[]
  /** metres climbed */
  elevation?: Span[]
  /**
   * The workout's route, only when an id was given. 'consent': Health Connect has one but Kata may not read it
   * (exercise routes not allowed); 'none': no route (no GPS fix), or the workout is gone.
   */
  route?: RouteResult
}

export type RouteResult = { state: 'data'; points: Located[] } | { state: 'consent' } | { state: 'none' }

/** The native side: android/.../HealthPlugin.kt. Errors carry `code`: DENIED, BUSY or FAILED. */
export interface HealthBridge {
  status(): Promise<HealthStatus>
  /** Resolves with the status afterwards, also when the window closed without changing anything. */
  requestAccess(): Promise<HealthStatus>
  openAccessSettings(): Promise<void>
  /** The app's label: "Kata", or "Kata test" in debug builds. */
  appName(): Promise<{ name: string }>
  listWorkouts(o: { from: number; to: number; source?: string }): Promise<{ workouts: WorkoutSummary[]; sources: SourceApp[] }>
  /** `id`: the workout's record id, to read its route too. */
  readMeasures(o: { from: number; to: number; source: string; id?: string }): Promise<RawMeasures>
  /**
   * Health Connect's dialog to allow one workout's route (it can also offer "Always allow").
   * Resolves 'none' when refused. For the workout details screen; nothing calls it yet.
   */
  requestRoute(o: { id: string }): Promise<RouteResult>
}

export const health = registerPlugin<HealthBridge>('KataHealth')
