import { db, type KataDB } from '../data/db'
import type { HealthBridge } from './bridge'
import { getConnection, saveConnection } from './connection'
import { readFrom, type Workout } from './import'
import { toMeasures } from './measures'
import { importWorkouts, knownWorkouts } from './store'

/** Apps write a workout and its measures one after the other, and an import is final: wait until it is complete. */
export const SETTLE_MS = 60_000

export type SyncResult =
  | { state: 'done'; added: number; waiting: number }
  | { state: 'off' | 'denied' | 'busy' | 'unavailable' | 'failed' }

let running: Promise<SyncResult> | null = null

/** One sync at a time: a second caller gets the result of the running one. */
export function syncNow(bridge: HealthBridge, store: KataDB = db, now: () => number = Date.now): Promise<SyncResult> {
  running ??= run(bridge, store, now).finally(() => {
    running = null
  })
  return running
}

async function run(bridge: HealthBridge, store: KataDB, now: () => number): Promise<SyncResult> {
  const c = getConnection()
  if (!c.on || !c.source) return { state: 'off' }
  const source = c.source.app
  try {
    const status = await bridge.status()
    if (status.availability !== 'available') return { state: 'unavailable' }
    if (!status.granted.includes('exercise')) return { state: 'denied' }

    const at = now()
    const { workouts } = await bridge.listWorkouts({ from: readFrom(at, c.lastSync ?? null, c.since), to: at, source })
    const known = await knownWorkouts(store)
    // A workout that began before the source was chosen came from the previous source.
    const fresh = workouts.filter((w) => !known(w) && w.startedAt >= (c.since ?? 0))
    const ready = fresh.filter((w) => at - w.modifiedAt >= SETTLE_MS)
    const full: Workout[] = []
    for (const { modifiedAt: _, ...w } of ready) {
      const raw = await bridge.readMeasures({ from: w.startedAt, to: w.endedAt, source })
      full.push({ ...w, ...toMeasures(raw, w.startedAt, w.endedAt) })
    }

    // Disconnected or changed meanwhile: do not write.
    const current = getConnection()
    if (!current.on || current.source?.app !== source) return { state: 'off' }
    const plan = await importWorkouts(full, store)
    const added = plan.handled.filter((h) => h.outcome === 'imported' || h.outcome === 'merged').length
    saveConnection({ ...getConnection(), lastSync: at, lastAdded: added })
    return { state: 'done', added, waiting: fresh.length - ready.length }
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code
    return { state: code === 'DENIED' ? 'denied' : code === 'BUSY' ? 'busy' : 'failed' }
  }
}
