import { useEffect, useRef } from 'react'
import { still } from './motion'
import { ARMS, armPath, EYES, HEAD, lift, NOTES, PLAY_MS, TILT } from './octopus-shape'

let greeted = false

/**
 * The octopus, Drum Coach's logo (2026-12-30: Daniel's apps have sea animals, each in its own colour). It plays one paradiddle when the
 * app opens, each of its eight arms one stroke, as Beckon's orca swims: a hello, and nothing waits for it. With `cue` it plays again: a
 * session is done, or there is a new version.
 */
export function Octopus({ cue = false }: { cue?: boolean }) {
  const ref = useRef<SVGSVGElement>(null)
  const run = useRef(0)
  useEffect(() => {
    if ((greeted && !cue) || still()) return
    greeted = true
    const arms = NOTES.map((n) => ref.current!.querySelector(`[data-arm="${n.side}:${n.arm}"]`)!)
    const mine = ++run.current
    const began = performance.now()
    requestAnimationFrame(function frame(now) {
      if (mine !== run.current) return
      const t = now - began
      NOTES.forEach((n, i) => arms[i].setAttribute('d', armPath(ARMS[n.arm], n.side, t < PLAY_MS ? lift(n, t) : 0)))
      if (t < PLAY_MS) requestAnimationFrame(frame)
    })
  }, [cue])
  return (
    <svg className="octopus" viewBox="-235 -225 470 440" ref={ref} aria-hidden>
      <defs>
        <linearGradient id="orchid" gradientUnits="userSpaceOnUse" x1="0" y1="-215" x2="0" y2="205">
          <stop />
          <stop offset="1" />
        </linearGradient>
      </defs>
      <g transform={`rotate(${TILT})`}>
        <g className="body">
          <path d={HEAD} />
          {([1, -1] as const).map((side) =>
            ARMS.map((a, i) => <path key={`${side}:${i}`} data-arm={`${side}:${i}`} d={armPath(a, side)} />),
          )}
        </g>
        <g className="eyes">
          {EYES.map((e) => (
            <ellipse key={e.cx} cx={e.cx} cy={e.cy} rx="13" ry="17" transform={`rotate(${e.turn} ${e.cx} ${e.cy})`} />
          ))}
        </g>
      </g>
    </svg>
  )
}
