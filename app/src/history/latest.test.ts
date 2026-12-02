import { describe, expect, it } from 'vitest'
import type { ActivityRow, SessionRow } from '../data/db'
import { latestTiles, relativeDay } from './latest'

const TZ = 'UTC'
const at = (iso: string) => Date.parse(iso)
const NOW = at('2026-12-02T12:00:00Z')

const act = (id: string, iso: string, extra: Partial<ActivityRow> = {}): ActivityRow => ({
  id, type: 'run', startedAt: at(iso), durationSeconds: 1864, source: 'manual', ...extra,
})
const ses = (id: string, iso: string, extra: Partial<SessionRow> = {}): SessionRow => ({
  id, startedAt: at(iso), finishedAt: at(iso) + 600000, routineName: 'Morning stretch', category: 'stretch', mode: 'play-all',
  durationSeconds: 600, stepsDone: 5, stepsTotal: 5, roundsDone: 1, roundsTotal: 1, percent: 100, completed: true, ...extra,
})

describe('relativeDay', () => {
  it('says today, yesterday, then days ago for a week', () => {
    expect(relativeDay(at('2026-12-02T00:10:00Z'), NOW, TZ)).toBe('Today')
    expect(relativeDay(at('2026-12-01T23:50:00Z'), NOW, TZ)).toBe('Yesterday')
    expect(relativeDay(at('2026-11-30T08:00:00Z'), NOW, TZ)).toBe('2 days ago')
    expect(relativeDay(at('2026-11-26T08:00:00Z'), NOW, TZ)).toBe('6 days ago')
  })
  it('gives a short date from a week ago, with the year when not this year', () => {
    expect(relativeDay(at('2026-11-25T08:00:00Z'), NOW, TZ)).toBe('Nov 25')
    expect(relativeDay(at('2025-12-24T08:00:00Z'), NOW, TZ)).toBe('Dec 24, 2025')
  })
  it('follows local days', () => {
    // 01:00 UTC on Dec 2 is still Dec 1 in Montreal.
    expect(relativeDay(at('2026-12-02T01:00:00Z'), at('2026-12-02T15:00:00Z'), 'America/Montreal')).toBe('Yesterday')
  })
  it('treats a future time as today', () => {
    expect(relativeDay(NOW + 3600000, NOW, TZ)).toBe('Today')
  })
})

describe('latestTiles', () => {
  it('is empty without entries', () => {
    expect(latestTiles([], [], NOW, TZ)).toEqual([])
  })

  it('keeps the newest entry of each type, newest first', () => {
    const tiles = latestTiles(
      [ses('s-old', '2026-11-20T08:00:00Z'), ses('s-new', '2026-12-01T08:00:00Z'), ses('h1', '2026-11-24T08:00:00Z', { category: 'hiit' })],
      [act('r-old', '2026-11-10T08:00:00Z'), act('r-new', '2026-11-29T08:00:00Z'), act('w1', '2026-12-02T07:00:00Z', { type: 'walk' })],
      NOW, TZ,
    )
    expect(tiles.map((t) => t.key)).toEqual(['activity:walk', 'routine:stretch', 'activity:run', 'routine:hiit'])
    expect(tiles.map((t) => t.to)).toEqual(['/activity/w1', '/history/s-new', '/activity/r-new', '/history/h1'])
    expect(tiles.map((t) => t.when)).toEqual(['Today', 'Yesterday', '3 days ago', 'Nov 24'])
  })

  it('skips sessions where no step was done', () => {
    const tiles = latestTiles([ses('s1', '2026-11-30T08:00:00Z'), ses('s0', '2026-12-01T08:00:00Z', { stepsDone: 0, completed: false, percent: 0 })], [], NOW, TZ)
    expect(tiles.map((t) => t.to)).toEqual(['/history/s1'])
  })

  it('shows distance, duration and pace for an activity with a distance, and marks imports', () => {
    const [t] = latestTiles([], [act('r1', '2026-11-29T08:00:00Z', { distanceKm: 5.2, source: 'health-connect' })], NOW, TZ)
    expect(t).toMatchObject({ label: 'Run', value: '5.2 km', detail: '31:04 · 5:58 /km', imported: true, partial: false, kind: 'activity' })
    expect(t.color).toBe('var(--color-category-run)')
  })

  it('shows only the duration without a distance', () => {
    const [t] = latestTiles([], [act('b1', '2026-11-29T08:00:00Z', { type: 'bike', distanceKm: 0 })], NOW, TZ)
    expect(t).toMatchObject({ label: 'Bike', value: '31:04', detail: undefined, imported: false })
  })

  it('shows the routine name and duration, or the percent when stopped early', () => {
    const tiles = latestTiles([
      ses('s1', '2026-12-01T08:00:00Z'),
      ses('h1', '2026-11-24T08:00:00Z', { category: 'hiit', routineName: 'Full Body HIIT', completed: false, percent: 59.6, stepsDone: 6, stepsTotal: 10 }),
      ses('m1', '2026-11-23T08:00:00Z', { category: 'meditation', routineName: 'Breathe' }),
    ], [], NOW, TZ)
    expect(tiles[0]).toMatchObject({ label: 'Stretch', value: '10:00', detail: 'Morning stretch', partial: false, color: 'var(--color-category-stretch)' })
    expect(tiles[1]).toMatchObject({ label: 'HIIT', value: '60%', detail: 'Full Body HIIT', partial: true })
    expect(tiles[2]).toMatchObject({ label: 'Meditation', color: 'var(--color-category-mobility)' })
  })

  it('orders ties by type: activities first, then routine categories', () => {
    const iso = '2026-12-01T08:00:00Z'
    const tiles = latestTiles([ses('s1', iso, { category: 'strength' })], [act('o1', iso, { type: 'other' }), act('r1', iso)], NOW, TZ)
    expect(tiles.map((t) => t.key)).toEqual(['activity:run', 'activity:other', 'routine:strength'])
  })
})
