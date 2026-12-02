import type { ActivityRow, ActivityType, SessionRow } from '../data/db'
import { activityLabel, activityPace, formatPace } from '../data/activities'
import { formatDistance, formatDuration, MONTH_NAMES } from './calendar'
import { weekColor } from './home-week'
import { dayKey } from './streak'

/** One tile of Home's "Latest" section: the most recent entry of one type. */
export interface LatestTile {
  /** `activity:run`, `routine:stretch`... unique per tile. */
  key: string
  kind: 'activity' | 'session'
  /** Where the tile opens: the entry's details. */
  to: string
  /** "Run", "Stretch". */
  label: string
  /** CSS colour of the category dot. */
  color: string
  /** "Today", "Yesterday", "3 days ago", "Nov 24". */
  when: string
  /** The big number: "5.2 km", "31:04" or "60%". */
  value: string
  /** The line under it: "31:04 · 5:58 /km", or the routine name. */
  detail?: string
  /** Activity from an import (the watch). */
  imported: boolean
  /** Routine stopped before the end. */
  partial: boolean
  startedAt: number
}

const ROUTINE_LABEL: Record<string, string> = {
  strength: 'Strength',
  hiit: 'HIIT',
  stretch: 'Stretch',
  mobility: 'Mobility',
  meditation: 'Meditation',
}

const routineLabel = (category: string): string =>
  ROUTINE_LABEL[category] ?? (category ? category[0].toUpperCase() + category.slice(1) : 'Routine')

/** Whole calendar days between two day keys (b - a). */
function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)
}

/** "Today", "Yesterday", "2 days ago" … "6 days ago", then "Nov 24" (with the year when it is not this year). Local days. */
export function relativeDay(startedAt: number, now: number, timeZone?: string): string {
  const key = dayKey(startedAt, timeZone)
  const today = dayKey(now, timeZone)
  const n = daysBetween(key, today)
  if (n <= 0) return 'Today'
  if (n === 1) return 'Yesterday'
  if (n < 7) return `${n} days ago`
  const date = `${MONTH_NAMES[Number(key.slice(5, 7)) - 1].slice(0, 3)} ${Number(key.slice(8))}`
  return key.slice(0, 4) === today.slice(0, 4) ? date : `${date}, ${key.slice(0, 4)}`
}

function activityTile(a: ActivityRow, now: number, timeZone?: string): LatestTile {
  const hasDistance = a.distanceKm !== undefined && Number.isFinite(a.distanceKm) && a.distanceKm > 0
  const pace = activityPace(a)
  return {
    key: `activity:${a.type}`,
    kind: 'activity',
    to: `/activity/${a.id}`,
    label: activityLabel(a.type),
    color: 'var(--color-category-run)',
    when: relativeDay(a.startedAt, now, timeZone),
    value: hasDistance ? `${formatDistance(a.distanceKm!)} km` : formatDuration(a.durationSeconds),
    detail: hasDistance ? [formatDuration(a.durationSeconds), pace !== undefined ? `${formatPace(pace)} /km` : ''].filter(Boolean).join(' · ') : undefined,
    imported: a.source !== 'manual',
    partial: false,
    startedAt: a.startedAt,
  }
}

function sessionTile(s: SessionRow, now: number, timeZone?: string): LatestTile {
  return {
    key: `routine:${s.category}`,
    kind: 'session',
    to: `/history/${s.id}`,
    label: routineLabel(s.category),
    color: weekColor(s.category) ?? 'var(--color-textFaint)',
    when: relativeDay(s.startedAt, now, timeZone),
    value: s.completed ? formatDuration(s.durationSeconds) : `${Math.round(s.percent)}%`,
    detail: s.routineName,
    imported: false,
    partial: !s.completed,
    startedAt: s.startedAt,
  }
}

const ACTIVITY_ORDER: ActivityType[] = ['run', 'walk', 'bike', 'swim', 'other']
const ROUTINE_ORDER = Object.keys(ROUTINE_LABEL)

/** Stable rank for ties (same start time): activities first in their usual order, then routine categories. */
function rank(t: LatestTile): number {
  const [kind, type] = t.key.split(':')
  if (kind === 'activity') return ACTIVITY_ORDER.indexOf(type as ActivityType)
  const i = ROUTINE_ORDER.indexOf(type)
  return ACTIVITY_ORDER.length + (i < 0 ? ROUTINE_ORDER.length : i)
}

/**
 * The most recent entry of each type, newest first: activities by type (run, walk, bike, swim, other)
 * and played routines by category. Sessions where no step was done do not count. Empty when nothing was done.
 */
export function latestTiles(sessions: readonly SessionRow[], activities: readonly ActivityRow[], now: number, timeZone?: string): LatestTile[] {
  const newest = new Map<string, LatestTile>()
  const keep = (t: LatestTile) => {
    const prev = newest.get(t.key)
    if (!prev || t.startedAt > prev.startedAt) newest.set(t.key, t)
  }
  for (const a of activities) keep(activityTile(a, now, timeZone))
  for (const s of sessions) if (s.stepsDone > 0) keep(sessionTile(s, now, timeZone))
  return [...newest.values()].sort((a, b) => b.startedAt - a.startedAt || rank(a) - rank(b))
}
