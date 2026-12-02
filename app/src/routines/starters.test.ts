import { describe, expect, it } from 'vitest'
import { findExercise } from '../catalog'
import type { KataRoutine } from '../data/routine-types'
import { fingerprint, planStarters, STARTERS, type StarterRoutine } from './starters'

const NOW = 1_800_000_000_000
const install = (existing: KataRoutine[], starters?: readonly StarterRoutine[]) => {
  const p = planStarters(existing, starters, NOW)
  const byId = new Map(existing.map((r) => [r.id, r]))
  for (const r of p.save) byId.set(r.id, r)
  return { plan: p, routines: [...byId.values()] }
}
const bump = (s: StarterRoutine): StarterRoutine => ({ ...s, blocks: s.blocks.map((b, i) => (i === 0 ? { ...b, repeat: b.repeat + 1 } : b)) })
const rename = (r: KataRoutine, name = 'Mine'): KataRoutine => ({ ...r, blocks: r.blocks.map((b, i) => (i === 0 ? { ...b, name } : b)) })

describe('the starter set', () => {
  it('has unique ids, uses only catalog exercises and leaves out Upper strength', () => {
    expect(new Set(STARTERS.map((s) => s.id)).size).toBe(STARTERS.length)
    expect(STARTERS.map((s) => s.name)).not.toContain('Upper strength')
    for (const s of STARTERS) for (const b of s.blocks) for (const st of b.steps) {
      if (st.ref.type === 'exercise') expect(findExercise(st.ref.exerciseId), `${s.name}: ${st.ref.exerciseId}`).toBeTruthy()
    }
  })
})

describe('planStarters', () => {
  it('adds every starter to an empty app, then has nothing to do', () => {
    const first = install([])
    expect(first.plan.added).toBe(STARTERS.length)
    expect(first.routines.every((r) => r.starter && !r.pinned && r.createdFrom === 'template')).toBe(true)
    expect(planStarters(first.routines, STARTERS, NOW)).toEqual({ save: [], conflicts: [], added: 0, updated: 0 })
  })

  it('never touches a routine the user changed while the starter stayed the same', () => {
    const { routines } = install([])
    const mine = routines.map((r, i) => (i === 0 ? rename(r) : r))
    expect(planStarters(mine, STARTERS, NOW).save).toEqual([])
  })

  it('updates an unchanged routine in place when the starter changes, keeping id, pin and last played', () => {
    const { routines } = install([])
    const r = { ...routines[0], pinned: true, lastDone: 5 }
    const next = STARTERS.map((s, i) => (i === 0 ? bump(s) : s))
    const p = planStarters([r, ...routines.slice(1)], next, NOW)
    expect(p.updated).toBe(1)
    expect(p.save).toMatchObject([{ id: r.id, pinned: true, lastDone: 5, starter: { fingerprint: fingerprint(next[0]) } }])
    expect(p.save[0].blocks[0].repeat).toBe(r.blocks[0].repeat + 1)
  })

  it('asks when both changed; keeping theirs is not asked again for the same starter', () => {
    const { routines } = install([])
    const mine = [rename(routines[0]), ...routines.slice(1)]
    const next = STARTERS.map((s, i) => (i === 0 ? bump(s) : s))
    const p = planStarters(mine, next, NOW)
    expect(p.save).toEqual([])
    expect(p.conflicts).toHaveLength(1)
    const { current, replacement, kept } = p.conflicts[0]
    expect(current).toBe(mine[0])
    expect(replacement.id).toBe(current.id)
    expect(replacement.blocks[0]).toMatchObject({ name: STARTERS[0].blocks[0].name, repeat: current.blocks[0].repeat + 1 })
    expect(kept.blocks).toEqual(current.blocks)
    expect(planStarters([kept, ...routines.slice(1)], next, NOW).conflicts).toEqual([])
  })

  it('adds a deleted starter again', () => {
    const { routines } = install([])
    expect(planStarters(routines.slice(1), STARTERS, NOW).added).toBe(1)
  })

  it('links routines from before starters by name: same content is marked, other content is asked about', () => {
    const fresh = install([]).routines.map(({ starter: _, ...r }) => r as KataRoutine)
    const same = planStarters(fresh, STARTERS, NOW)
    expect(same.added).toBe(0)
    expect(same.save).toHaveLength(STARTERS.length)
    expect(same.save.every((r) => r.starter)).toBe(true)
    expect(planStarters([rename(fresh[0]), ...fresh.slice(1)], STARTERS, NOW).conflicts).toHaveLength(1)
  })

  it('ignores ids, dates, pin and key order when comparing content', () => {
    const { routines } = install([])
    const r = routines[0]
    const shuffled = { ...r, id: 'x', pinned: true, updatedAt: 1, blocks: r.blocks.map((b) => Object.fromEntries(Object.entries(b).reverse()) as typeof b) }
    expect(fingerprint(shuffled)).toBe(fingerprint(STARTERS[0]))
  })
})
