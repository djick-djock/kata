import { expect, it } from 'vitest'
import { exportAll, importAll } from '../backup/backup'
import { deleteActivity, getActivity, listActivities, saveActivity } from '../data/activities'
import { KataDB } from '../data/db'
import { loadSettings } from '../data/settings'
import type { Workout } from './import'
import { importWorkouts, loadHandled } from './store'

const w: Workout = { id: 'w1', sourceApp: 'gb', exerciseType: 'running', startedAt: 1_000_000_000_000, endedAt: 1_000_001_800_000, distanceMeters: 5000, caloriesKcal: 300 }

it('importing twice, even at once, adds the workout once', async () => {
  const store = new KataDB('hc-twice')
  await Promise.all([importWorkouts([w], store), importWorkouts([w], store)])
  expect(await importWorkouts([w], store)).toEqual({ activities: [], handled: [] })
  expect(await listActivities(store)).toHaveLength(1)
  expect(await loadHandled(store)).toHaveLength(1)
})

it('an edit keeps calories and survives the next import', async () => {
  const store = new KataDB('hc-edit')
  await importWorkouts([w], store)
  const row = (await getActivity('hc-w1', store))!
  await saveActivity({ ...row, distanceKm: 4.9 }, store)
  await importWorkouts([w], store)
  expect(await getActivity('hc-w1', store)).toMatchObject({ distanceKm: 4.9, calories: 300, source: 'health-connect', externalId: 'w1' })
})

it('a deleted activity stays deleted, also after a backup moves to another device', async () => {
  const store = new KataDB('hc-delete')
  await importWorkouts([w], store)
  await deleteActivity('hc-w1', store)
  const other = new KataDB('hc-delete-other')
  await importAll(other, JSON.parse(JSON.stringify(await exportAll(store))))
  for (const s of [store, other]) {
    await importWorkouts([w], s)
    expect(await listActivities(s)).toEqual([])
  }
  // The shared settings reader ignores the ledger row (this is what Kata Light runs).
  expect((await loadSettings(other)).volume).toBe(0.7)
})

it('works on a database with rows from before calories and the ledger existed', async () => {
  const store = new KataDB('hc-old')
  await store.activities.put({ id: 'old', type: 'run', startedAt: 5, durationSeconds: 60, source: 'manual' })
  await importWorkouts([w], store)
  expect((await listActivities(store)).map((a) => a.id)).toEqual(['hc-w1', 'old'])
})

it('a failed write leaves nothing half done', async () => {
  const store = new KataDB('hc-fail')
  await store.open()
  store.settings.hook('creating', () => { throw new Error('disk') })
  await expect(importWorkouts([w], store)).rejects.toThrow()
  expect(await listActivities(store)).toEqual([])
})
