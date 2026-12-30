import { useEffect, useMemo, useState } from 'react'
import type { Tab } from '../App'
import { useApp, exerciseTitle, stickingText } from '../state'
import { db } from '../db/dexie'
import { planSession } from '../srs/planner'
import { isDue } from '../srs/scheduler'
import type { PlanItem } from '../srs/planner'
import { exerciseById } from '../generators'
import { STAGES } from '../model/exercise'
import { Icon, ModeTile } from './Icon'
import { Octopus } from './Octopus'
import { Seg } from './Seg'
import { streak } from './stats'
import { useNewVersion } from './update'
import { track } from '../telemetry'

const LENGTHS = [10, 20, 30]

export function Home({ onStart, onOpen }: { onStart: (plan: PlanItem[]) => void; onOpen: (tab: Tab) => void }) {
  const { t, settings, updateSettings, cards, exercises, unlocked, version } = useApp()
  const [minutes, setMinutes] = useState(settings.sessionMinutes)
  const newVersion = useNewVersion()
  const [streakDays, setStreakDays] = useState(0)

  useEffect(() => {
    db.reviews.toArray().then((r) => setStreakDays(streak(r)))
  }, [version])

  const plan = useMemo(
    () =>
      planSession({
        exercises,
        cards,
        now: new Date(),
        minutes,
        newPerSession: minutes <= 10 ? 1 : settings.newPerSession,
        highestUnlocked: unlocked,
      }),
    [exercises, cards, minutes, settings.newPerSession, unlocked],
  )

  const now = new Date()
  const dueCount = [...cards.values()].filter((c) => isDue(c, now)).length
  const newCount = plan.filter((p) => p.mode === 'new').length

  return (
    <div className="screen home">
      <header className="top">
        <button className="round" onClick={() => onOpen('settings')} aria-label={t('nav.settings')}>
          <Icon name="settings-2" />
        </button>
        <span className="gap" />
        <button className="round" onClick={() => onOpen('library')} aria-label={t('nav.library')}>
          <Icon name="library" />
        </button>
        <button className="round" onClick={() => onOpen('stats')} aria-label={t('nav.stats')}>
          <Icon name="chart-no-axes-column" />
        </button>
      </header>

      <section className="hello">
        <Octopus cue={newVersion} />
        <h1>{t('home.question')}</h1>
      </section>

      <section>
        <div className="list-head">
          <h2>
            {[t('home.items', { n: plan.length }), t('home.due', { n: dueCount }), t('home.new', { n: newCount })].join(', ')}
          </h2>
          {streakDays > 0 && <span>{t('home.streak', { n: streakDays })}</span>}
        </div>
        <ol className="rows">
          {plan.map((p, i) => {
            const ex = exerciseById(p.exerciseId)!
            return (
              <li key={`${p.exerciseId}-${p.mode}`} className={i === 0 ? 'first' : ''} style={{ animationDelay: `${i * 35}ms` }}>
                <ModeTile mode={p.mode} label={t(`mode.${p.mode}` as Parameters<typeof t>[0])} />
                <span className="what">
                  <b>{exerciseTitle(ex, t)}</b>
                  <small>{stickingText(ex, settings.lang)}</small>
                </span>
                <span className="num">
                  {p.bpm} {t('player.bpm')}
                </span>
              </li>
            )
          })}
        </ol>
        <p className="aside">
          {t('home.stage')}: {t(`family.${STAGES[unlocked]}`)}. {t('home.tip')}
        </p>
      </section>

      <footer className="dock">
        <div role="status">
          {newVersion && (
            <div className="box update">
              <span>{t('update.new')}</span>
              <button
                onClick={() => {
                  track('update')
                  location.reload()
                }}
              >
                {t('update.reload')}
              </button>
            </div>
          )}
        </div>
        <div className="box composer">
          <Seg
            label={t('home.question')}
            value={minutes}
            options={LENGTHS.map((m) => ({ value: m, label: t('home.minutes', { n: m }) }))}
            onChange={(m) => {
              setMinutes(m)
              updateSettings({ sessionMinutes: m })
            }}
          />
          <button className="go" onClick={() => onStart(plan)} aria-label={t('home.startFor', { n: minutes })}>
            <span>
              <Icon name="play" />
            </span>
          </button>
        </div>
      </footer>
    </div>
  )
}
