/** The choices and last result on this phone. Like the last backup date, it is not part of a backup. */
export interface Connection {
  on: boolean
  source?: { app: string; label: string }
  /** Set when the source was changed: earlier workouts came from the previous one. */
  since?: number
  lastSync?: number
  /** Workouts added by the last sync. */
  lastAdded?: number
}

const KEY = 'kata.health'
const EVENT = 'kata-health'

export function getConnection(): Connection {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return typeof v === 'object' && v !== null && 'on' in v ? (v as Connection) : { on: false }
  } catch {
    return { on: false }
  }
}

export function saveConnection(c: Connection): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c))
  } catch {
    /* storage unavailable: the user connects again next time */
  }
  window.dispatchEvent(new Event(EVENT))
}

export function onConnectionChange(fn: () => void): () => void {
  window.addEventListener(EVENT, fn)
  return () => window.removeEventListener(EVENT, fn)
}

/** Pure. The first source brings the past 30 days; a different one only brings what comes after the change. */
export function withSource(c: Connection, source: { app: string; label: string }, now: number): Connection {
  if (!c.source) return { ...c, on: true, source }
  if (c.source.app === source.app) return { ...c, on: true, source }
  return { on: true, source, since: now }
}
