import { useState } from 'react'
import { listRoutines, saveRoutine } from '../data/routines'
import { planStarters, type StarterConflict } from '../routines/starters'
import { Sheet } from '../ui/Sheet'

function summary(added: number, updated: number, asked: number): string {
  const parts = [added && `${added} added`, updated && `${updated} updated`].filter(Boolean)
  if (!parts.length) return asked ? 'Nothing else to change.' : 'Starter routines are up to date.'
  return `Starter routines: ${parts.join(', ')}.`
}

/**
 * Installs the starter routines, then asks about each routine the user changed while its starter changed too.
 * Returns the action, whether it runs, and the sheet to render; `onDone` gets a short result to show.
 */
export function useStarterInstall(onDone: (message: string) => void) {
  const [conflicts, setConflicts] = useState<StarterConflict[]>([])
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')

  async function install() {
    if (busy) return
    setBusy(true)
    try {
      const plan = planStarters(await listRoutines())
      // The list shows the most recently saved first: one millisecond apart keeps the set in its own order.
      const at = Date.now()
      for (const [i, r] of plan.save.entries()) await saveRoutine(r, undefined, at - i)
      const message = summary(plan.added, plan.updated, plan.conflicts.length)
      if (plan.conflicts.length) {
        setResult(message)
        setConflicts(plan.conflicts)
      } else onDone(message)
    } finally {
      setBusy(false)
    }
  }

  async function choose(c: StarterConflict, keep: boolean) {
    await saveRoutine(keep ? c.kept : c.replacement)
    const rest = conflicts.filter((x) => x !== c)
    setConflicts(rest)
    if (!rest.length) onDone(result)
  }

  const sheet = conflicts.length > 0 && (
    <Sheet title="You changed these" onClose={() => { void Promise.all(conflicts.map((c) => saveRoutine(c.kept))).then(() => { setConflicts([]); onDone(result) }) }}>
      <p className="sheet__hint">The starter version of these routines is new. Replace yours with it, or keep yours as it is.</p>
      <ul className="plain-list">
        {conflicts.map((c) => (
          <li key={c.current.id} className="conflict">
            <strong className="conflict__name">{c.current.name}</strong>
            <span className="conflict__actions">
              <button type="button" className="btn" onClick={() => void choose(c, true)}>Keep mine</button>
              <button type="button" className="btn btn--primary" onClick={() => void choose(c, false)}>Replace</button>
            </span>
          </li>
        ))}
      </ul>
    </Sheet>
  )
  return { install, busy, sheet }
}
