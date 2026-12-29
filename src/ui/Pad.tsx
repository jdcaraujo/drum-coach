import { useEffect, useRef } from 'react'
import { still } from './motion'

const HELLO = 'RLRRLRLL'
const STEP_MS = 190
let greeted = false

/** The practice pad on the home screen. It plays one paradiddle when the app opens, as Beckon's orca swims: a hello, and nothing waits for it. */
export function Pad() {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (greeted || still()) return
    greeted = true
    const svg = ref.current!
    const total = STEP_MS * HELLO.length + 200
    for (const hand of ['R', 'L']) {
      const up = hand === 'R' ? 16 : -16
      const frames: Keyframe[] = [{ offset: 0, transform: 'none' }]
      ;[...HELLO].forEach((h, i) => {
        if (h !== hand) return
        const at = 200 + i * STEP_MS
        // The first stroke of each group of four is the accent: the stick comes from higher
        const lift = i % 4 === 0 ? up * 1.5 : up * 0.7
        frames.push({ offset: (at - 95) / total, transform: `rotate(${lift}deg)`, easing: 'ease-in' })
        frames.push({ offset: at / total, transform: 'none', easing: 'ease-out' })
      })
      frames.push({ offset: 1, transform: 'none' })
      svg.querySelector(`.stick-${hand}`)!.animate(frames, total)
    }
    const top = svg.querySelector('.pad-top')!
    ;[...HELLO].forEach((_, i) =>
      top.animate([{ transform: `translateY(${i % 4 === 0 ? 2.5 : 1.2}px)` }, { transform: 'none' }], {
        delay: 200 + i * STEP_MS,
        duration: 150,
        easing: 'ease-out',
      }),
    )
  }, [])
  return (
    <svg className="pad" viewBox="0 0 120 92" ref={ref} aria-hidden>
      <defs>
        <linearGradient id="sea" gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="0" y2="88">
          <stop />
          <stop offset="1" />
        </linearGradient>
      </defs>
      <path className="pad-side" d="M14 62v8c0 10 20 18 46 18s46-8 46-18v-8z" />
      <g className="pad-top">
        <ellipse className="pad-rim" cx="60" cy="62" rx="46" ry="18" />
        <ellipse className="pad-skin" cx="60" cy="61" rx="35" ry="12.5" />
      </g>
      <g className="stick stick-L">
        <path d="M10 14 48 55" />
        <circle cx="50" cy="57" r="4.6" />
      </g>
      <g className="stick stick-R">
        <path d="M110 14 72 55" />
        <circle cx="70" cy="57" r="4.6" />
      </g>
    </svg>
  )
}
