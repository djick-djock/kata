import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { listSessions, type SessionRow } from '../data/sessions'
import { listActivities, type ActivityRow } from '../data/activities'
import { latestTiles, type LatestTile } from './latest'

/** Home's "Latest" tiles, again whenever sessions or activities change (an import can add some while Home is open). */
export function useLatest(now: Date): LatestTile[] | null {
  const [data, setData] = useState<{ sessions: SessionRow[]; activities: ActivityRow[] } | null>(null)
  useEffect(() => {
    const sub = liveQuery(() => Promise.all([listSessions(), listActivities()])).subscribe({
      next: ([sessions, activities]) => setData({ sessions, activities }),
      error: () => setData({ sessions: [], activities: [] }),
    })
    return () => sub.unsubscribe()
  }, [])
  return data && latestTiles(data.sessions, data.activities, now.getTime())
}
