import { describe, expect, it } from 'vitest'
import { toMeasures, totalDuring } from './measures'

const s = (from: number, to: number, value: number) => ({ from: from * 1000, to: to * 1000, value })
const total = (...spans: ReturnType<typeof s>[]) => totalDuring(spans, 100_000, 200_000)

describe('totalDuring', () => {
  it('is undefined with nothing usable', () => {
    expect(totalDuring(undefined, 0, 1)).toBeUndefined()
    expect(total()).toBeUndefined()
    expect(total(s(100, 200, 0), s(100, 200, NaN), s(150, 150, 5), s(0, 100, 5), s(200, 300, 5))).toBeUndefined()
  })
  it('adds the pieces, and cuts those that stick out', () => {
    expect(total(s(100, 110, 30), s(110, 120, 40))).toBe(70)
    expect(total(s(90, 110, 20), s(190, 210, 40))).toBe(30)
  })
  it('a record of the whole workout wins over the day\'s small ones', () => {
    expect(total(s(101, 199, 5000), s(100, 160, 2900), s(160, 220, 2800))).toBe(5000)
  })
  it('counts time covered twice once', () => {
    expect(total(s(100, 150, 50), s(100, 150, 50))).toBe(50)
    expect(total(s(100, 150, 50), s(125, 175, 50))).toBe(75)
  })
})

it('uses active calories, else the total the app wrote', () => {
  const calories = (raw: object) => toMeasures(raw, 100_000, 200_000).caloriesKcal
  expect(calories({ activeCalories: [s(100, 200, 300)], totalCalories: [s(100, 200, 340)] })).toBe(300)
  expect(calories({ activeCalories: [], totalCalories: [s(100, 200, 340)] })).toBe(340)
  expect(calories({})).toBeUndefined()
})
