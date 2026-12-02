// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../App'
import { db } from '../data/db'
import { saveRoutine } from '../data/routines'
import type { RoutineStep } from '../data/routine-types'
import { blankRoutine, customStep } from '../routines/model'

afterEach(cleanup)

async function seed(id: string, name: string, exerciseIds: string[]) {
  const r = blankRoutine()
  r.id = id
  r.name = name
  r.blocks[0].steps = exerciseIds.map((e) => ({ ...customStep({ name: e, measure: { type: 'time', seconds: 30 } }), ref: { type: 'exercise', exerciseId: e } as RoutineStep['ref'] }))
  await saveRoutine(r)
}

beforeEach(async () => {
  await db.routines.clear()
})

const start = (path: string) => render(<MemoryRouter initialEntries={['/exercises', path]} initialIndex={1}><App /></MemoryRouter>)

describe('exercise used in', () => {
  it('shows the count for one routine', async () => {
    await seed('r1', 'Evening', ['child-pose'])
    start('/exercises/child-pose')
    expect(await screen.findByRole('button', { name: 'Used in 1 routine' })).toBeTruthy()
  })

  it('lists the right routines in the sheet and opens one', async () => {
    await seed('r1', 'Evening', ['child-pose', 'child-pose'])
    await seed('r2', 'Morning', ['child-pose'])
    await seed('r3', 'Other', ['cat-cow'])
    start('/exercises/child-pose')
    fireEvent.click(await screen.findByRole('button', { name: 'Used in 2 routines' }))
    const sheet = await screen.findByRole('dialog', { name: 'Used in' })
    expect(sheet.textContent).toContain('Evening')
    expect(sheet.textContent).toContain('Morning')
    expect(sheet.textContent).not.toContain('Other')
    fireEvent.click(screen.getByRole('button', { name: /Morning/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Morning' })).toBeTruthy()
  })

  it('shows nothing when no routine uses the exercise', async () => {
    await seed('r3', 'Other', ['cat-cow'])
    start('/exercises/child-pose')
    await screen.findByRole('heading', { level: 1 })
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByText(/Used in/)).toBeNull()
  })
})
