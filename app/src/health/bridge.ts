import { registerPlugin } from '@capacitor/core'
import type { Workout } from './import'

/** Access Kata can have. Only 'exercise' is needed; the others add detail. */
export type Access = 'exercise' | 'distance' | 'activeCalories' | 'totalCalories' | 'heartRate'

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
export type WorkoutSummary = Omit<Workout, 'distanceMeters' | 'caloriesKcal' | 'heartRate'> & { modifiedAt: number }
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
}

/** The native side: android/.../HealthPlugin.kt. Errors carry `code`: DENIED, BUSY or FAILED. */
export interface HealthBridge {
  status(): Promise<HealthStatus>
  requestAccess(): Promise<HealthStatus>
  openAccessSettings(): Promise<void>
  listWorkouts(o: { from: number; to: number; source?: string }): Promise<{ workouts: WorkoutSummary[]; sources: SourceApp[] }>
  readMeasures(o: { from: number; to: number; source: string }): Promise<RawMeasures>
}

export const health = registerPlugin<HealthBridge>('KataHealth')
