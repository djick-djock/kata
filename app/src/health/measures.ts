import type { RawMeasures, Span } from './bridge'
import type { Workout } from './import'

const SAME_MS = 2000

/**
 * Total of one app's records over a workout. Apps may write one record for the workout and also small ones
 * for the day, so: a record that spans the workout is the answer; otherwise the parts inside it are added,
 * and time covered twice counts once. Undefined when there is nothing.
 */
export function totalDuring(spans: readonly Span[] | undefined, from: number, to: number): number | undefined {
  const valid = (spans ?? []).filter((s) => Number.isFinite(s.value) && s.value > 0 && s.to > s.from && s.to > from && s.from < to)
  if (!valid.length) return undefined
  const whole = valid.filter((s) => Math.abs(s.from - from) <= SAME_MS && Math.abs(s.to - to) <= SAME_MS)
  if (whole.length) return Math.max(...whole.map((s) => s.value))
  let covered = from
  let total = 0
  for (const s of [...valid].sort((a, b) => a.from - b.from || a.to - b.to)) {
    const start = Math.max(s.from, covered)
    const end = Math.min(s.to, to)
    if (end <= start) continue
    total += (s.value * (end - start)) / (s.to - s.from)
    covered = end
  }
  return total > 0 ? total : undefined
}

/** Active calories when the app wrote them, else its total. The detail samples go to details.ts as they are. */
export function toMeasures(raw: RawMeasures, from: number, to: number): Pick<Workout, 'distanceMeters' | 'caloriesKcal' | 'heartRate' | 'detail'> {
  return {
    distanceMeters: totalDuring(raw.distance, from, to),
    caloriesKcal: totalDuring(raw.activeCalories, from, to) ?? totalDuring(raw.totalCalories, from, to),
    heartRate: raw.heartRate,
    detail: {
      route: raw.route?.state === 'data' ? raw.route.points : undefined,
      routeBlocked: raw.route?.state === 'consent',
      speed: raw.speed,
      cadence: raw.cadence,
      steps: totalDuring(raw.steps, from, to),
      elevationGainM: totalDuring(raw.elevation, from, to),
    },
  }
}
