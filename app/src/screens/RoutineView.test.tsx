// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../App'
import { db } from '../data/db'
import { saveRoutine } from '../data/routines'
import { blankRoutine, customStep } from '../routines/model'

afterEach(cleanup)
beforeEach(async () => {
  await db.routines.clear()
  const r = blankRoutine()
  r.id = 'r1'
  r.name = 'After the run'
  r.blocks[0].name = 'Legs'
  r.blocks[0].steps.push(customStep({ name: 'Calf stretch', measure: { type: 'time', seconds: 30 }, perSide: true }))
  await saveRoutine(r)
})

const start = (path: string) => render(<MemoryRouter initialEntries={['/routines', path]} initialIndex={1}><App /></MemoryRouter>)

describe('routine view', () => {
  it('shows the routine without editing controls', async () => {
    start('/routines/r1')
    expect(await screen.findByRole('heading', { level: 1, name: 'After the run' })).toBeTruthy()
    expect(screen.getByText('Calf stretch')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Play all/ })).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button', { name: /Add exercise|Delete/ })).toBeNull()
  })

  it('opens from the list, edits, and comes back to the view', async () => {
    start('/routines')
    fireEvent.click(await screen.findByRole('link', { name: 'Open After the run' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    expect(await screen.findByRole('textbox', { name: 'Routine name' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'After the run' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Routines' })).toBeTruthy()
  })

  it('opens the details of a step', async () => {
    start('/routines/r1')
    fireEvent.click(await screen.findByRole('button', { name: 'Details: Calf stretch' }))
    expect(await screen.findByRole('dialog', { name: 'Details' })).toBeTruthy()
  })

  it('leaves an editor opened directly to the view', async () => {
    start('/routines/r1/edit')
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeTruthy()
  })
})
