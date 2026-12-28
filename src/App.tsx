import { useEffect, useState } from 'react'
import { AppProvider, useApp } from './state'
import type { PlanItem } from './srs/planner'
import { Home } from './ui/Home'
import { Library } from './ui/Library'
import { Stats } from './ui/Stats'
import { Settings } from './ui/Settings'
import { SessionPlayer } from './ui/SessionPlayer'
import { Sky } from './ui/Sky'
import { installGlobalTracking, track } from './telemetry'

type Tab = 'today' | 'library' | 'stats' | 'settings'

const TABS: Tab[] = ['today', 'library', 'stats', 'settings']

function Shell() {
  const { ready, t } = useApp()
  const [tab, setTab] = useState<Tab>('today')
  // The tiles rise once, when the app opens; not on every tab
  const [moved, setMoved] = useState(false)
  const [session, setSession] = useState<{ plan: PlanItem[]; source: 'today' | 'library' } | null>(null)

  useEffect(() => installGlobalTracking(), [])
  useEffect(() => {
    if (!session) track('screen_view', { screen: tab })
  }, [tab, session])

  if (!ready) return <div className="screen" aria-busy="true"><main><div className="tile wait" /><div className="tile wait" /></main></div>

  if (session) {
    return <SessionPlayer plan={session.plan} source={session.source} onExit={() => setSession(null)} />
  }

  const nav = (
    <nav className="tabs">
      {TABS.map((id) => (
        <button
          key={id}
          aria-current={tab === id ? 'page' : undefined}
          onClick={() => {
            setMoved(true)
            setTab(id)
            scrollTo(0, 0)
          }}
        >
          {t(`nav.${id}`)}
        </button>
      ))}
    </nav>
  )

  return (
    <div className={`screen ${moved ? '' : 'arrive'}`}>
      {tab === 'today' ? (
        <Home
          nav={nav}
          onStart={(plan) => {
            setMoved(true)
            setSession({ plan, source: 'today' })
          }}
        />
      ) : (
        <>
          <main>
            {tab === 'library' && <Library onPractice={(plan) => setSession({ plan, source: 'library' })} />}
            {tab === 'stats' && <Stats />}
            {tab === 'settings' && <Settings />}
          </main>
          <footer className="glass">{nav}</footer>
        </>
      )}
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Sky />
      <Shell />
    </AppProvider>
  )
}
