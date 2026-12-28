import { useEffect, useRef } from 'react'

const seeds = Array.from({ length: 700 }, () => [Math.random(), Math.random(), Math.random(), Math.random()])

/** The night sky from valueyonder.com and Ask Orca. Drawn once and still, so it costs nothing while the click runs. */
export function Sky() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const sky = ref.current!
    const dark = matchMedia('(prefers-color-scheme: dark)')
    let drawnWidth = 0
    function draw() {
      const c = sky.getContext('2d')
      if (!c) return
      const w = innerWidth
      const h = Math.max(screen.height, innerHeight)
      const ratio = Math.min(devicePixelRatio || 1, 2)
      drawnWidth = w
      sky.style.height = `${h}px`
      sky.width = w * ratio
      sky.height = h * ratio
      c.scale(ratio, ratio)
      if (!dark.matches) return
      const base = c.createLinearGradient(0, 0, 0, h)
      base.addColorStop(0, '#06070d')
      base.addColorStop(0.5, '#0a0b15')
      base.addColorStop(1, '#06070e')
      c.fillStyle = base
      c.fillRect(0, 0, w, h)
      const bloom = c.createRadialGradient(w * 0.82, h * 0.04, 0, w * 0.82, h * 0.04, w * 0.5)
      bloom.addColorStop(0, 'rgba(6,182,212,.12)')
      bloom.addColorStop(1, 'rgba(6,182,212,0)')
      c.fillStyle = bloom
      c.fillRect(0, 0, w, h)
      for (const [x, y, size, light] of seeds.slice(0, Math.floor((w * h) / 2600))) {
        const bright = light < 0.025
        const r = bright ? 1.4 + size * 0.8 : 0.35 + size ** 3 * 1.2
        c.beginPath()
        c.arc(x * w, y * h, r, 0, 7)
        c.fillStyle = `rgba(255,255,255,${bright ? 0.9 : light * 0.6 + 0.3})`
        c.fill()
      }
    }
    const onResize = () => {
      if (innerWidth !== drawnWidth) draw()
    }
    draw()
    dark.addEventListener('change', draw)
    addEventListener('resize', onResize)
    return () => {
      dark.removeEventListener('change', draw)
      removeEventListener('resize', onResize)
    }
  }, [])
  return <canvas id="sky" ref={ref} aria-hidden />
}
