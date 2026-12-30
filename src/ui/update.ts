import { useSyncExternalStore } from 'react'

// The service worker fetches a new version by itself and takes over, but an open page keeps the one it started with. When that
// happens the home screen offers to reload, as Beckon does. Never by itself, and never in a session.
let ready = false
const listeners = new Set<() => void>()
const sw = navigator.serviceWorker as ServiceWorkerContainer | undefined

if (sw) {
  let controlled = Boolean(sw.controller) // the very first install also takes over, and that is not a new version
  sw.addEventListener('controllerchange', () => {
    if (controlled) {
      ready = true
      listeners.forEach((l) => l())
    }
    controlled = true
  })
  // Left open for days, the browser would look only once a day
  const look = () => {
    if (!document.hidden) sw.getRegistration().then((r) => r?.update()).catch(() => {})
  }
  document.addEventListener('visibilitychange', look)
  setInterval(look, 60 * 60 * 1000)
}

export const useNewVersion = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => ready,
  )
