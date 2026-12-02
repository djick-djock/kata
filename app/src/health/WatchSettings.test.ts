// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { HealthStatus } from './bridge'
import { missingText, routeText } from './WatchSettings'

const status = (granted: HealthStatus['granted']): HealthStatus => ({ availability: 'available', granted })
const every: HealthStatus['granted'] = ['exercise', 'distance', 'activeCalories', 'heartRate', 'speed', 'steps', 'cadence', 'elevation']

describe('watch settings text', () => {
  it('names each missing measure in plain words', () => {
    expect(missingText(status(every))).toBeNull()
    expect(missingText(status(['exercise', 'distance', 'totalCalories', 'heartRate']))).toBe('No access to pace, steps, cadence, elevation: new workouts come without.')
  })

  it('says how to allow routes once a workout has one Kata could not read', () => {
    expect(routeText(status(every), 0)).toBeNull()
    expect(routeText(status([...every, 'route']), 2)).toBeNull()
    expect(routeText(status(every), 1)).toBe('1 workout has a route Kata may not read yet. In Health Connect, open App permissions, then Kata, open Exercise routes and choose Always allow. Then sync again.')
    expect(routeText(status(every), 1, 'Kata test')).toContain('Kata test may not read yet. In Health Connect, open App permissions, then Kata test, open')
    expect(routeText(status(every), 3)).toMatch(/^3 workouts have a route/)
  })
})
