import { useEffect, useState } from 'react'
import { AppProvider, useApp } from './state'
import type { PlanItem } from './srs/planner'
import { Home } from './ui/Home'
import { Library } from './ui/Library'
import { Stats } from './ui/Stats'
import { Settings } from './ui/Settings'
import { SessionPlayer } from './ui/SessionPlayer'
import { Bar } from './ui/Bar'
import { travel } from './ui/motion'
import { installGlobalTracking, track } from './telemetry'

export type Tab = 'today' | 'library' | 'stats' | 'settings'

function Shell() {
  const { ready, t } = useApp()
  const [tab, setTab] = useState<Tab>('today')
  const [session, setSession] = useState<{ plan: PlanItem[]; source: 'today' | 'library' } | null>(null)

  useEffect(() => installGlobalTracking(), [])
  useEffect(() => {
    if (!session) track('screen_view', { screen: tab })
  }, [tab, session])

  // The phone's Back goes from an inner screen to Today, instead of out of the app
  useEffect(() => {
    const onPop = () => {
      setTab((history.state?.tab as Tab) ?? 'today')
      scrollTo(0, 0)
    }
    onPop()
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [])

  function open(to: Tab) {
    history.pushState({ tab: to }, '')
    setTab(to)
    scrollTo(0, 0)
  }

  if (!ready) return <div className="screen" aria-busy="true"><header className="top" /></div>

  if (session) {
    return <SessionPlayer plan={session.plan} source={session.source} onExit={() => travel(() => setSession(null))} />
  }

  if (tab === 'today') {
    return <Home onOpen={open} onStart={(plan) => travel(() => setSession({ plan, source: 'today' }))} />
  }

  return (
    <div className="screen">
      <Bar title={t(`nav.${tab}`)} onBack={() => history.back()} />
      <main className="inner" key={tab}>
        {tab === 'library' && <Library onPractice={(plan) => travel(() => setSession({ plan, source: 'library' }))} />}
        {tab === 'stats' && <Stats />}
        {tab === 'settings' && <Settings />}
      </main>
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}
