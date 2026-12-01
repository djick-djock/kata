import { db, type KataDB } from '../data/db'
import { HEALTH_SOURCE, planImport, type HandledWorkout, type ImportPlan, type Workout } from './import'

/** Settings-table row, so it is in every backup and both builds accept it. */
const LEDGER_KEY = 'health.handled'

export async function loadHandled(store: KataDB = db): Promise<HandledWorkout[]> {
  const value = (await store.settings.get(LEDGER_KEY))?.value
  return Array.isArray(value) ? (value as HandledWorkout[]) : []
}

/** Ids that an import would skip, to avoid reading their measures again. */
export async function knownIds(store: KataDB = db): Promise<Set<string>> {
  const rows = await store.activities.where('externalId').above('').toArray()
  return new Set([...(await loadHandled(store)).map((h) => h.id), ...rows.flatMap((a) => (a.source === HEALTH_SOURCE && a.externalId ? [a.externalId] : []))])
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
