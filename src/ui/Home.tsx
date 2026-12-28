import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useApp, exerciseTitle, stickingText } from '../state'
import { db } from '../db/dexie'
import { planSession } from '../srs/planner'
import { isDue } from '../srs/scheduler'
import type { PlanItem } from '../srs/planner'
import { exerciseById } from '../generators'
import { STAGES } from '../model/exercise'
import { LimbGrid } from './LimbGrid'
import { streak } from './stats'

const LENGTHS = [10, 20, 30]

export function Home({ onStart, nav }: { onStart: (plan: PlanItem[]) => void; nav: ReactNode }) {
  const { t, settings, updateSettings, cards, exercises, unlocked, version } = useApp()
  const [minutes, setMinutes] = useState(settings.sessionMinutes)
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

  const first = plan[0] && exerciseById(plan[0].exerciseId)!

  return (
    <>
      <main className="home">
        <section className="tile">
          <header>
            <h1>{t('home.greeting')}</h1>
            <p className="muted">{streakDays > 0 ? t('home.streak', { n: streakDays }) : t('home.noStreak')}</p>
          </header>
          {first && (
            <div className="first-up">
              <p>
                <span className="muted">{t('home.first')}</span> <strong>{exerciseTitle(first, t)}</strong>
              </p>
              <LimbGrid exercise={first} />
            </div>
          )}
        </section>

        <section className="tile">
          <h2 id="length-title">{t('home.length')}</h2>
          <div className="chips" role="radiogroup" aria-labelledby="length-title">
            {LENGTHS.map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={minutes === m}
                className="chip"
                onClick={() => {
                  setMinutes(m)
                  updateSettings({ sessionMinutes: m })
                }}
              >
                {t('home.minutes', { n: m })}
              </button>
            ))}
          </div>
          <p className="muted small">
            {[
              t('home.items', { n: plan.length }),
              t('home.due', { n: dueCount }),
              t('home.new', { n: newCount }),
            ].join(', ')}
          </p>
          <ol className="plan-list">
            {plan.map((p, i) => {
              const ex = exerciseById(p.exerciseId)!
              return (
                <li key={`${p.exerciseId}-${i}`}>
                  <span className="grow">
                    <strong>{exerciseTitle(ex, t)}</strong>
                    <span className="sticking small muted">{stickingText(ex, settings.lang)}</span>
                  </span>
                  <span className="right">
                    {p.bpm} {t('player.bpm')}
                    <span className="block small muted">{t(`mode.${p.mode}` as Parameters<typeof t>[0])}</span>
                  </span>
                </li>
              )
            })}
          </ol>
        </section>

        <p className="aside muted small">
          {t('home.stage')}: {t(`family.${STAGES[unlocked]}`)}. {t('home.tip')}
        </p>
      </main>
      <footer className="glass">
        <button className="btn primary" onClick={() => onStart(plan)}>
          {t('home.startFor', { n: minutes })}
        </button>
        {nav}
      </footer>
    </>
  )
}
