// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../App'
import { db } from '../data/db'
import { listRoutines, saveRoutine } from '../data/routines'
import { blankRoutine } from '../routines/model'
import { STARTERS } from '../routines/starters'

afterEach(cleanup)
beforeEach(() => db.routines.clear())

const open = () => render(<MemoryRouter initialEntries={['/routines']}><App /></MemoryRouter>)

describe('starter routines', () => {
  it('fills an empty app from the Routines screen', async () => {
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Add starter routines' }))
    expect(await screen.findByRole('status')).toHaveProperty('textContent', `Starter routines: ${STARTERS.length} added.`)
    expect(await screen.findAllByRole('link', { name: /^Open / })).toHaveLength(STARTERS.length)
  })

  it('asks before replacing a routine of the same name, and keeps it when asked to', async () => {
    const mine = blankRoutine()
    mine.name = STARTERS[0].name
    await saveRoutine(mine)
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'New' }))
    fireEvent.click(await screen.findByRole('button', { name: /Starter routines/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Keep mine' }))
    await waitFor(async () => expect(await listRoutines()).toHaveLength(STARTERS.length))
    const kept = (await listRoutines()).find((r) => r.id === mine.id)
    expect(kept?.blocks).toEqual(mine.blocks)
    expect(kept?.starter?.id).toBe(STARTERS[0].id)
  })
})
