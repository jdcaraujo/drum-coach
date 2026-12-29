import { useState } from 'react'
import { useApp, exerciseTitle, exerciseSubtitle, stickingText } from '../state'
import { STAGES } from '../model/exercise'
import type { Exercise } from '../model/exercise'
import { newCard, isDue } from '../srs/scheduler'
import type { PlanItem } from '../srs/planner'
import { Icon } from './Icon'
import { LimbGrid } from './LimbGrid'
import { track } from '../telemetry'

export function Library({ onPractice }: { onPractice: (plan: PlanItem[]) => void }) {
  const { t, settings, exercises, progress, cards, putCard } = useApp()
  const [open, setOpen] = useState<number | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const now = new Date()

  async function togglePin(ex: Exercise) {
    const c = cards.get(ex.id) ?? newCard(ex, now)
    await putCard({ ...c, pinned: !c.pinned })
    track('pin', { pinned: !c.pinned, started: cards.has(ex.id) }, ex.id)
  }

  return (
    <>
      <p className="intro">{t('lib.pinHint')}</p>
      {STAGES.map((family, stage) => {
        const p = progress[stage]
        const list = exercises.filter((e) => e.stage === stage)
        const page = list[0]?.bookPage
        return (
          <section key={family} className="stage">
            <button className="stage-head" onClick={() => {
                if (open !== stage) track('stage_open', { stage, unlocked: p.unlocked })
                setOpen(open === stage ? null : stage)
              }} aria-expanded={open === stage}>
              <span className="tile plain">{p.unlocked ? stage + 1 : <Icon name="lock" />}</span>
              <span className="what">
                <b>{t(`family.${family}`)}</b>
                <small>
                  {p.unlocked
                    ? t('lib.cards', { intro: p.introduced, total: p.total, solid: p.solid })
                    : t('lib.locked')}
                  {page ? `, ${t('player.book', { n: page })}` : ''}
                </small>
              </span>
              <Icon name="chevron-down" />
            </button>
            {open === stage && (
              <div className="stage-body">
                {!p.unlocked && <p className="muted small">{t('lib.lockedHint')}</p>}
                <ul className="ex-list">
                  {list.map((ex) => {
                    const c = cards.get(ex.id)
                    const sub = exerciseSubtitle(ex, t)
                    const isOpen = selected === ex.id
                    return (
                      <li key={ex.id} className={isOpen ? 'open' : ''}>
                        <button className="ex-row" aria-expanded={isOpen} onClick={() => {
                            if (!isOpen) track('exercise_open', { stage, started: !!c }, ex.id)
                            setSelected(isOpen ? null : ex.id)
                          }}>
                          <span>
                            <strong>{exerciseTitle(ex, t)}</strong>
                            {sub && <span className="small muted"> + {sub}</span>}
                            <span className="sticking small muted block">{stickingText(ex, settings.lang)}</span>
                          </span>
                          <span className="small right">
                            {c?.pinned && <span className="block muted">{t('lib.pinned')}</span>}
                            {c ? (
                              <>
                                {c.bestCleanBpm || '–'}/{ex.targetBpm}
                                {isDue(c, now) && <em className="due"> {t('lib.due')}</em>}
                              </>
                            ) : (
                              <span className="muted">{t('lib.notStarted')}</span>
                            )}
                          </span>
                        </button>
                        {isOpen && (
                          <div className="ex-detail">
                            <LimbGrid exercise={ex} />
                            <div className="actions">
                              <button className="btn" onClick={() => togglePin(ex)}>
                                <Icon name="pin" />
                                {c?.pinned ? t('lib.unpin') : t('lib.pin')}
                              </button>
                              <button
                                className="btn primary grow"
                                onClick={() =>
                                  onPractice([{ exerciseId: ex.id, mode: c ? 'review' : 'new', bpm: c?.bpm ?? ex.startBpm }])
                                }
                              >
                                <Icon name="play" />
                                {t('lib.practice')}
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </section>
        )
      })}
    </>
  )
}
