import { db, type ActivityRow, type KataDB, type WorkoutDetails } from '../data/db'
import { HEALTH_SOURCE, isKnown, planImport, type HandledWorkout, type ImportPlan, type Workout } from './import'

/** Settings-table row, so it is in every backup and both builds accept it. */
const LEDGER_KEY = 'health.handled'

export async function loadHandled(store: KataDB = db): Promise<HandledWorkout[]> {
  const value = (await store.settings.get(LEDGER_KEY))?.value
  return Array.isArray(value) ? (value as HandledWorkout[]) : []
}

/** Tells which workouts an import would skip, to avoid reading their measures again. */
export async function knownWorkouts(store: KataDB = db): Promise<(w: Pick<Workout, 'id' | 'startedAt' | 'endedAt'>) => boolean> {
  const existing = { activities: await store.activities.where('externalId').above('').toArray(), handled: await loadHandled(store) }
  return (w) => isKnown(w, existing)
}

/** Applies the import rules in one transaction, so two imports at once cannot both add a workout. */
export async function importWorkouts(workouts: readonly Workout[], store: KataDB = db): Promise<ImportPlan> {
  return store.transaction('rw', store.activities, store.sessions, store.settings, async () => {
    const handled = await loadHandled(store)
    const plan = planImport(workouts, { activities: await store.activities.toArray(), sessions: await store.sessions.toArray(), handled })
    if (plan.activities.length) await store.activities.bulkPut(plan.activities)
    if (plan.handled.length) await store.settings.put({ key: LEDGER_KEY, value: [...handled, ...plan.handled] })
    return plan
  })
}

/** Activities imported from Health Connect: the only ones details are added to later. */
export async function importedActivities(store: KataDB = db): Promise<ActivityRow[]> {
  return (await store.activities.where('externalId').above('').toArray()).filter((a) => a.source === HEALTH_SOURCE)
}

/**
 * Adds details to activities that are still imported, still the same workout and still without details
 * (or with a blocked route). Only `details` is written: whatever the user changed stays. Returns how many.
 */
export async function fillDetails(fills: readonly { activityId: string; externalId: string; details: WorkoutDetails }[], store: KataDB = db): Promise<number> {
  if (!fills.length) return 0
  return store.transaction('rw', store.activities, async () => {
    let n = 0
    for (const f of fills) {
      const row = await store.activities.get(f.activityId)
      if (!row || row.source !== HEALTH_SOURCE || row.externalId !== f.externalId) continue
      if (row.details !== undefined && !row.details.routeBlocked) continue
      await store.activities.update(f.activityId, { details: f.details })
      n++
    }
    return n
  })
}

/** Imported workouts whose route Health Connect has but Kata was not allowed to read. */
export async function blockedRoutes(store: KataDB = db): Promise<number> {
  return (await importedActivities(store)).filter((a) => a.details?.routeBlocked).length
}
