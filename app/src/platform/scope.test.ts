import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/** Shared code must not know which build it runs in: only src/platform and src/health may. */
const ALLOWED = /^src\/(platform|health)\/|^src\/vite-env\.d\.ts$/

it('only platform and health code refers to Capacitor or the Android build', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .map((f) => join('src', f).replaceAll('\\', '/'))
    .filter((f) => /\.(ts|tsx)$/.test(f) && !ALLOWED.test(f))
  expect(files.length).toBeGreaterThan(50)
  expect(files.filter((f) => /@capacitor|__ANDROID__/.test(readFileSync(f, 'utf8')))).toEqual([])
})
