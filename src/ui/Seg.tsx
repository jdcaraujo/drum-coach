import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { still } from './motion'

interface Props<V> {
  label: string
  value: V
  options: Array<{ value: V; label: ReactNode }>
  onChange: (v: V) => void
}

const LEAD = [620, 40]
const TRAIL = [170, 19]

/** One choice out of a few. The pill stretches to it: the edge facing the move is stiff, the other is soft (Beckon's motion.js). */
export function Seg<V extends string | number>({ label, value, options, onChange }: Props<V>) {
  const box = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLElement>(null)
  const edges = useRef([
    { x: 0, v: 0, t: 0 },
    { x: 0, v: 0, t: 0 },
  ])
  const placed = useRef(false)

  useLayoutEffect(() => {
    const el = box.current!
    let raf = 0
    const [a, b] = edges.current
    const draw = () => {
      pill.current!.style.transform = `translateX(${a.x}px)`
      pill.current!.style.width = `${Math.max(0, b.x - a.x)}px`
    }
    function aim(slide: boolean) {
      const on = el.querySelector<HTMLElement>('[aria-checked="true"]')
      if (!on) return
      cancelAnimationFrame(raf)
      const right = on.offsetLeft > a.t
      a.t = on.offsetLeft
      b.t = a.t + on.offsetWidth
      if (!slide || still()) {
        for (const s of [a, b]) {
          s.x = s.t
          s.v = 0
        }
        return draw()
      }
      const springs = [
        { s: a, k: right ? TRAIL : LEAD },
        { s: b, k: right ? LEAD : TRAIL },
      ]
      let last = performance.now()
      const frame = (now: number) => {
        const dt = Math.min((now - last) / 1000, 1 / 30) / 4
        last = now
        for (let i = 0; i < 4; i++) {
          for (const { s, k } of springs) {
            s.v += (-k[0] * (s.x - s.t) - k[1] * s.v) * dt
            s.x += s.v * dt
          }
        }
        const done = springs.every(({ s }) => Math.abs(s.x - s.t) < 0.3 && Math.abs(s.v) < 0.3)
        if (done) for (const { s } of springs) s.x = s.t
        draw()
        if (!done) raf = requestAnimationFrame(frame)
      }
      raf = requestAnimationFrame(frame)
    }
    aim(placed.current)
    placed.current = true
    // The first call only reports the size it already has
    let first = true
    const sized = new ResizeObserver(() => {
      if (!first) aim(false)
      first = false
    })
    sized.observe(el)
    return () => {
      cancelAnimationFrame(raf)
      sized.disconnect()
    }
  }, [value])

  return (
    <div className="seg" role="radiogroup" aria-label={label} ref={box}>
      <i className="pill" ref={pill} />
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
