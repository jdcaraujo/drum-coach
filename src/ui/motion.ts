import { flushSync } from 'react-dom'

// Beckon's motion: short, only on a change he caused or needs to see, and none of it under "reduce motion".
export const EASE = 'cubic-bezier(.2, .7, .2, 1)'
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** From the list into an exercise: its icon and name travel to the bar, and the rest fades in. */
export function travel(change: () => void) {
  const go = () => {
    flushSync(change)
    scrollTo(0, 0)
  }
  if (!document.startViewTransition || still() || document.hidden) return go()
  document.startViewTransition(go).ready.catch(() => {})
}
