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

const ready = () => render(<MemoryRouter initialEntries={['/routines', '/play/r1']} initialIndex={1}><App /></MemoryRouter>)

describe('ready screen routine details', () => {
  it('opens the routine read-only, and Back returns to the ready screen', async () => {
    ready()
    fireEvent.click(await screen.findByRole('button', { name: 'Routine details' }))
    const layer = await screen.findByRole('dialog', { name: 'Routine details' })
    expect(layer.textContent).toContain('Calf stretch')
    expect(layer.textContent).toContain('Legs')
    expect(layer.querySelector('a')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy()
  })

  it('opens a step, and back from it returns to the layer', async () => {
    ready()
    fireEvent.click(await screen.findByRole('button', { name: 'Routine details' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Details: Calf stretch' }))
    expect(await screen.findByRole('dialog', { name: 'Details' })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Back' })[0])
    expect(screen.queryByRole('dialog', { name: 'Details' })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Routine details' })).toBeTruthy()
  })
})
