import type { KataRoutine, RoutineBlock, RoutineStep } from '../data/routine-types'
import data from './starters.json'
import { resolveRoutine, uid } from './model'

/**
 * Starter routines: complete, ready-made routines shipped inside both builds (unlike TEMPLATES, which
 * only set the timing). Edit `starters.json` to change the set; the rules below keep users' changes safe.
 */

type Stripped<T> = Omit<T, 'id'>
export interface StarterRoutine {
  /** Stable, never reused: it links an installed routine to its starter. */
  id: string
  name: string
  category: KataRoutine['category']
  blocks: (Stripped<RoutineBlock> & { steps: Stripped<RoutineStep>[] })[]
}

export const STARTERS: readonly StarterRoutine[] = (data as unknown as { routines: StarterRoutine[] }).routines

/** What a routine holds, without ids, dates or pin, in a stable text: equal text, same content. */
export function fingerprint(r: Pick<KataRoutine, 'name' | 'category'> & { blocks: readonly (Stripped<RoutineBlock> & { steps: readonly Stripped<RoutineStep>[] })[] }): string {
  const resolved = resolveRoutine({
    id: '', pinned: false, createdFrom: 'template', createdAt: 0, updatedAt: 0, name: r.name, category: r.category,
    blocks: r.blocks.map((b) => ({ ...b, id: '', steps: b.steps.map((s) => ({ ...s, id: '' })) })),
  })
  const content = {
    name: resolved.name.trim(),
    category: resolved.category,
    blocks: resolved.blocks.map(({ id: _b, ...b }) => ({ ...b, steps: b.steps.map(({ id: _s, ...s }) => s) })),
  }
  return JSON.stringify(content, (_, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v))
}

/** The starter's content with fresh ids, on top of `base` (a new routine, or the one it replaces). */
function fill(starter: StarterRoutine, base: KataRoutine): KataRoutine {
  return {
    ...base,
    name: starter.name,
    category: starter.category,
    blocks: starter.blocks.map((b) => ({ ...structuredClone(b), id: uid(), steps: b.steps.map((s) => ({ ...structuredClone(s), id: uid() })) })),
    starter: { id: starter.id, fingerprint: fingerprint(starter) },
  }
}

export interface StarterConflict {
  /** The user's routine, as it is. */
  current: KataRoutine
  /** It, with the starter's content. */
  replacement: KataRoutine
  /** It, unchanged, but marked so the same starter version is not asked about again. */
  kept: KataRoutine
}

export interface StarterPlan {
  /** New routines and routines to update: save them all. */
  save: KataRoutine[]
  /** Routines the user changed while the starter changed too: ask, then save `replacement` or `kept`. */
  conflicts: StarterConflict[]
  added: number
  updated: number
}

/**
 * What installing the starters does to `existing`:
 * - missing (never installed, or deleted): added;
 * - same content as the starter: only marked;
 * - changed by the user, starter unchanged since it was installed (or since the user kept theirs): left alone;
 * - unchanged by the user, starter changed: updated in place (pin and last played kept);
 * - both changed, or an unmarked routine with a starter's name and other content: asked about.
 */
export function planStarters(existing: readonly KataRoutine[], starters: readonly StarterRoutine[] = STARTERS, now = Date.now()): StarterPlan {
  const plan: StarterPlan = { save: [], conflicts: [], added: 0, updated: 0 }
  for (const starter of starters) {
    const s = fingerprint(starter)
    const routine = existing.find((r) => r.starter?.id === starter.id) ?? existing.find((r) => !r.starter && r.name.trim() === starter.name)
    if (!routine) {
      plan.save.push(fill(starter, { id: uid(), name: '', category: starter.category, pinned: false, blocks: [], createdFrom: 'template', createdAt: now, updatedAt: now }))
      plan.added++
      continue
    }
    const current = fingerprint(routine)
    const mark = { id: starter.id, fingerprint: s }
    if (current === s) {
      if (routine.starter?.fingerprint !== s) plan.save.push({ ...routine, starter: mark })
    } else if (routine.starter?.fingerprint === s) {
      // The user changed it and the starter has not changed since: theirs stays.
    } else if (routine.starter && current === routine.starter.fingerprint) {
      plan.save.push(fill(starter, routine))
      plan.updated++
    } else {
      plan.conflicts.push({ current: routine, replacement: fill(starter, routine), kept: { ...routine, starter: mark } })
    }
  }
  return plan
}
