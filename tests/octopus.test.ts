import { expect, it } from 'vitest'
import { lift, NOTES, PLAY_MS } from '../src/ui/octopus-shape'

it('gives each of the eight arms one stroke of the paradiddle', () => {
  expect(NOTES.map((n) => (n.side > 0 ? 'R' : 'L')).join('')).toBe('RLRRLRLL')
  expect(new Set(NOTES.map((n) => `${n.side}:${n.arm}`)).size).toBe(8)
  expect(NOTES.every((n) => n.arm < 4)).toBe(true)
})

it('starts and ends with every arm at rest, and lands on the beat', () => {
  for (const n of NOTES) {
    expect(lift(n, 0)).toBe(0)
    expect(lift(n, n.at)).toBeCloseTo(0)
    expect(lift(n, PLAY_MS)).toBe(0)
  }
})
