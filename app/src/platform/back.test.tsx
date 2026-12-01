// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { runBackHandler, useBackHandler } from './back'

function Layer({ onBack, active }: { onBack: () => void; active?: boolean }) {
  useBackHandler(onBack, active)
  return null
}
afterEach(cleanup)

it('does nothing when nothing is open', () => {
  expect(runBackHandler()).toBe(false)
})

it('calls the last opened layer, then the one below once it closes', () => {
  const player = vi.fn()
  const sheet = vi.fn()
  const ui = (open: boolean) => <><Layer onBack={player} />{open && <Layer onBack={sheet} />}</>
  const { rerender } = render(ui(false))
  rerender(ui(true))
  rerender(ui(true)) // re-rendering must not reorder
  expect(runBackHandler()).toBe(true)
  expect([player.mock.calls.length, sheet.mock.calls.length]).toEqual([0, 1])
  rerender(ui(false))
  runBackHandler()
  expect([player.mock.calls.length, sheet.mock.calls.length]).toEqual([1, 1])
})

it('uses the latest callback and ignores inactive layers', () => {
  const first = vi.fn()
  const second = vi.fn()
  const { rerender } = render(<Layer onBack={first} />)
  rerender(<Layer onBack={second} />)
  runBackHandler()
  expect(first).not.toHaveBeenCalled()
  expect(second).toHaveBeenCalledOnce()
  rerender(<Layer onBack={second} active={false} />)
  expect(runBackHandler()).toBe(false)
})
