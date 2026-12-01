import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { listSessions } from '../data/sessions'
import { listActivities } from '../data/activities'
import { toEntries } from './calendar'
import { homeWeek, type HomeWeek } from './home-week'
import type { DayEntry } from './streak'

/**
 * Loads the history entries (sessions and logged activities) behind Home's week strip and streak,
 * again whenever they change (an import can add activities while the screen is open).
 */
async function load(): Promise<DayEntry[]> {
  const [sessions, activities] = await Promise.all([listSessions(), listActivities()])
  return toEntries(sessions, activities)
}

export function useHomeWeek(now: Date): HomeWeek | null {
  const [entries, setEntries] = useState<DayEntry[] | null>(null)
  useEffect(() => {
    const sub = liveQuery(load).subscribe({ next: setEntries, error: () => setEntries([]) })
    return () => sub.unsubscribe()
  }, [])
  return entries && homeWeek(entries, now)
}
