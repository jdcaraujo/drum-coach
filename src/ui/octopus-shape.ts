// The octopus is a head and eight arms. Each arm is a centre line that bends, given a width, so that it can move. public/icon.svg is the same drawing.
export const TILT = -11
export const HEAD =
  'M0 -218C62 -218 102 -170 102 -108C102 -66 86 -38 78 -8C72 14 74 34 66 52L-66 52C-74 34 -72 14 -78 -8C-86 -38 -102 -66 -102 -108C-102 -170 -62 -218 0 -218z'
export const EYES = [
  { cx: -40, cy: -42, turn: 12 },
  { cx: 40, cy: -42, turn: -12 },
]

export type Side = 1 | -1 // 1 is right
/** Where it starts, its first heading (degrees: 0 is outwards, 90 down), how much it bends and then curls, its length and its width */
type Arm = { x: number; y: number; heading: number; bend: number; curl: number; length: number; width: number }
/** One side, from the outside in */
export const ARMS: Arm[] = [
  { x: 52, y: -14, heading: 6, bend: 6, curl: -150, length: 222, width: 40 },
  { x: 50, y: 12, heading: 33, bend: 2, curl: -122, length: 222, width: 38 },
  { x: 34, y: 32, heading: 60, bend: 0, curl: -95, length: 182, width: 34 },
  { x: 13, y: 40, heading: 85, bend: 0, curl: -80, length: 152, width: 28 },
]

const N = 26
/** An arm's outline. `up` is 0 at rest and about 1 lifted: it rises from the shoulder and uncurls, clear of the head. */
export function armPath(a: Arm, side: Side, up = 0): string {
  const under: number[][] = []
  const over: number[][] = []
  let { x, y } = a
  let end = { x, y, r: 0, turn: 0 }
  // The left arms curl a little less, so that it isn't a mirror image
  const curl = a.curl * (side > 0 ? 1 : 0.82) * (1 - 0.55 * Math.max(0, up))
  for (let i = 0; i <= N; i++) {
    const u = i / N
    const rest = a.heading + a.bend * u + curl * Math.max(0, (u - 0.42) / 0.58) ** 1.5
    const h = ((rest - up * 34 * Math.min(1, u * 2.2)) * Math.PI) / 180
    const r = (a.width * (1 - u) ** 0.85 + 13) / 2
    under.push([x - Math.sin(h) * r, y + Math.cos(h) * r])
    over.push([x + Math.sin(h) * r, y - Math.cos(h) * r])
    end = { x, y, r, turn: h + Math.PI / 2 }
    x += (Math.cos(h) * a.length) / N
    y += (Math.sin(h) * a.length) / N
  }
  const tip = [1, 2, 3, 4, 5].map((k) => {
    const at = end.turn - (k * Math.PI) / 6
    return [end.x + end.r * Math.cos(at), end.y + end.r * Math.sin(at)]
  })
  return `M${[...under, ...tip, ...over.reverse()].map(([px, py]) => `${(side * px).toFixed(1)} ${py.toFixed(1)}`).join('L')}z`
}

const STEP_MS = 260
const START_MS = 320
type Note = { side: Side; arm: number; at: number; accent: boolean }
/** A paradiddle: each stroke takes the next arm on its side, and the first of each four is the accent */
export const NOTES: Note[] = []
for (const [i, hand] of [...'RLRRLRLL'].entries()) {
  const side = hand === 'R' ? 1 : -1
  NOTES.push({ side, arm: NOTES.filter((n) => n.side === side).length, at: START_MS + i * STEP_MS, accent: i % 4 === 0 })
}
export const PLAY_MS = START_MS + NOTES.length * STEP_MS

/** How far up a note's arm is, `t` ms after the start: it rises, falls on the beat and gives a little */
export function lift(n: Note, t: number): number {
  const u = (t - n.at + 280) / 280
  const size = n.accent ? 1.25 : 0.8
  if (u <= 0) return 0
  if (u < 0.6) return size * Math.sin((u / 0.6) * (Math.PI / 2))
  if (u < 1) return size * (1 - ((u - 0.6) / 0.4) ** 2)
  return t - n.at < 160 ? -0.12 * size * Math.sin(((t - n.at) / 160) * Math.PI) : 0
}
