import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useApp, getAudio, exerciseTitle, exerciseSubtitle, stickingText } from '../state'
import type { RatedBefore } from '../state'
import { db } from '../db/dexie'
import { exerciseById } from '../generators'
import { Metronome } from '../audio/metronome'
import { MicListener } from '../audio/mic'
import { analyze, groupNotes, isReliable, matchWindow, nearestOffsetMs } from '../audio/timingAnalysis'
import { track, setTelemetrySession } from '../telemetry'
import { newCard, rate } from '../srs/scheduler'
import { tempoPlayedLongest } from '../srs/tempo'
import type { PlanItem } from '../srs/planner'
import type { BpmChange, RatingName, TimingSummary } from '../model/card'
import { HANDS, limbsUsed } from '../model/exercise'
import { Icon, ModeTile } from './Icon'
import { LimbGrid } from './LimbGrid'
import { still } from './motion'
import { Octopus } from './Octopus'
import { TimingStrip } from './TimingStrip'

type Phase = 'ready' | 'playing' | 'rate' | 'done'

interface Attempt {
  readyAt: number
  startAt: number
  stopAt: number
  startBpm: number
  playedSec: number
  loops: number
  bpmChanges: BpmChange[]
  /** Only after Undo: how long it took the first time */
  durationSec: number | null
  latencySource: 'calibrated' | 'device'
}

/** The last answer or skip, and everything Undo needs to put back */
interface Last {
  title: string
  exerciseId: string
  idx: number
  queue: PlanItem[]
  done: number
  bpm: number
  revealed: boolean
  timing: TimingSummary | null
  live: number[]
  attempt: Attempt
  /** Not there after a skip, which changes no data */
  before?: RatedBefore
  rating?: RatingName
  nextBpm?: number
}

const RATINGS: RatingName[] = ['again', 'hard', 'good', 'easy']

interface Props {
  plan: PlanItem[]
  /** Where the session was started from, for the usage log */
  source: 'today' | 'library'
  onExit: () => void
}

export function SessionPlayer({ plan, source, onExit }: Props) {
  const { t, settings, cards, putCard, maxUnlocked, undoReview, refresh } = useApp()
  const [queue, setQueue] = useState<PlanItem[]>(plan)
  const [idx, setIdx] = useState(0)
  const [phase, setPhase] = useState<Phase>('ready')
  const [bpm, setBpmState] = useState(plan[0]?.bpm ?? 60)
  const bpmRef = useRef(bpm)
  const setBpm = (v: number) => {
    bpmRef.current = v
    setBpmState(v)
  }
  const [guide, setGuide] = useState(settings.guide)
  const [micOn, setMicOn] = useState(settings.micEnabled)
  const [micError, setMicError] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [pos, setPos] = useState({ n: -1, index: -1, muted: false })
  const [live, setLive] = useState<number[]>([])
  const [timing, setTiming] = useState<TimingSummary | null>(null)
  const [last, setLast] = useState<Last | null>(null)
  const [done, setDone] = useState(0)

  const metro = useRef<Metronome | null>(null)
  const mic = useRef<MicListener | null>(null)
  const onsets = useRef<number[]>([])
  const onsetLevels = useRef<number[]>([])
  // Per-attempt facts for the review record and usage log
  const attempt = useRef<Attempt>({
    readyAt: Date.now(),
    startAt: 0,
    stopAt: 0,
    startBpm: 0,
    playedSec: 0,
    loops: 0,
    bpmChanges: [],
    durationSec: null,
    latencySource: 'device',
  })
  const latency = useRef(0)
  const raf = useRef(0)
  const startedAt = useRef(0)
  const sessionId = useRef<number | null>(null)
  const sessionStart = useRef(Date.now())
  const requeued = useRef(new Set<string>())
  const wakeLock = useRef<WakeLockSentinel | null>(null)

  const [upright, setUpright] = useState(() => innerHeight > innerWidth)
  useEffect(() => {
    const onResize = () => setUpright(innerHeight > innerWidth)
    addEventListener('resize', onResize)
    return () => removeEventListener('resize', onResize)
  }, [])

  // A tall pattern leaves no room for the Undo line above the box: it goes over the hint instead, and nothing moves
  const screen = useRef<HTMLDivElement>(null)
  const [tight, setTight] = useState(false)
  useLayoutEffect(() => {
    const box = screen.current?.querySelector('.composer')
    const above = screen.current?.querySelector('.toggles')
    if (!upright || !box || !above) return setTight(false)
    // From the end of the page, where he has scrolled to doesn't matter
    const free = Math.min(innerHeight, screen.current!.offsetHeight) - 76 - (above.getBoundingClientRect().bottom + scrollY)
    setTight(free < 72)
  }, [idx, phase, upright, last])

  const item = queue[idx]
  const ex = item ? exerciseById(item.exerciseId)! : null
  const card = item ? cards.get(item.exerciseId) : undefined

  // Beckon's light around the box while it works: here it beats with the click, and goes out with it in a silent bar
  const light = useRef<HTMLElement>(null)
  const beat = ex && phase === 'playing' && !pos.muted ? Math.floor(pos.n / ex.subdivision) : null
  const lit = beat !== null && ex !== null && beat >= -ex.beatsPerBar
  useEffect(() => {
    if (!lit || !ex || beat === null || still()) return
    const down = beat % ex.beatsPerBar === 0
    light.current?.animate([{ opacity: down ? 1 : 0.6 }, { opacity: 0 }], {
      duration: Math.min(700, (60000 / bpmRef.current) * 0.85),
      easing: 'ease-out',
    })
  }, [beat, lit])

  const created = useRef(false)
  const restoring = useRef(false)
  const saving = useRef(false)
  const movedAt = useRef(0)

  useEffect(() => {
    // Guard against React StrictMode running this twice in development
    if (created.current) return
    created.current = true
    db.sessions
      .add({ startedAt: sessionStart.current, plannedMinutes: settings.sessionMinutes, itemsDone: 0 })
      .then((id) => {
        sessionId.current = id
        setTelemetrySession(id)
        track('session_start', {
          source,
          plannedMinutes: settings.sessionMinutes,
          plan: plan.map((p) => ({ id: p.exerciseId, mode: p.mode, bpm: p.bpm })),
        })
        logItemReady(0)
      })
  }, [])

  useEffect(
    () => () => {
      stopAll()
      setTelemetrySession(undefined)
    },
    [],
  )

  // A fresh attempt starts whenever a new exercise comes up
  useEffect(() => {
    // Undo went back to it: it keeps the attempt it had
    if (restoring.current) {
      restoring.current = false
      return
    }
    // The first item is logged once the session id exists
    if (idx > 0) logItemReady(idx)
  }, [idx])

  function logItemReady(i: number) {
    const it = queue[i]
    if (!it) return
    attempt.current = { ...attempt.current, readyAt: Date.now(), bpmChanges: [], playedSec: 0, loops: 0, durationSec: null }
    track(
      'item_ready',
      { index: i, mode: it.mode, plannedBpm: it.bpm, cardRating: cards.get(it.exerciseId)?.lastRating ?? null },
      it.exerciseId,
    )
  }

  function stopAll() {
    cancelAnimationFrame(raf.current)
    metro.current?.stop()
    mic.current?.stop()
    wakeLock.current?.release().catch(() => {})
    wakeLock.current = null
  }

  /** Hide the grid in recall mode, and after two loops on cards you already play cleanly. */
  const hideAfterLoops =
    item?.mode === 'recall' ? 0 : item?.mode === 'review' && (card?.lastRating === 'good' || card?.lastRating === 'easy') ? 2 : null
  const hidden =
    !revealed &&
    phase !== 'rate' &&
    hideAfterLoops !== null &&
    (hideAfterLoops === 0 || (ex !== null && pos.n >= hideAfterLoops * ex.steps.length))

  async function start() {
    if (!ex || !item) return
    const ctx = await getAudio()
    if (!metro.current) metro.current = new Metronome(ctx)
    latency.current =
      settings.latencyMs ?? Math.round(((ctx.outputLatency || 0) + (ctx.baseLatency || 0)) * 1000)
    attempt.current.latencySource = settings.latencyMs !== null ? 'calibrated' : 'device'
    attempt.current.startAt = Date.now()
    attempt.current.durationSec = null
    setLast(null)
    attempt.current.startBpm = bpm
    onsets.current = []
    onsetLevels.current = []
    setLive([])
    setTiming(null)
    setMicError(null)
    if (micOn) {
      try {
        mic.current ??= new MicListener()
        await mic.current.start(ctx, settings.micSensitivity, (o) => {
          const tCorr = o.time - latency.current / 1000
          onsets.current.push(tCorr)
          onsetLevels.current.push(Math.round(o.level * 1000) / 1000)
          const m = metro.current!
          const recent = m.scheduled
            .filter((s) => s.n >= 0 && Math.abs(s.time - tCorr) < 0.3 && ex.steps[s.index].some((h) => HANDS.includes(h.limb)))
            .map((s) => s.time)
          const off = nearestOffsetMs(recent, tCorr, matchWindow(m.stepDur))
          if (off !== null) setLive((prev) => [...prev.slice(-23), off])
        })
      } catch (e) {
        setMicError((e as Error).message)
        track('mic_error', { message: (e as Error).message }, ex.id)
      }
    }
    metro.current.start({
      exercise: ex,
      bpm,
      volume: settings.clickVolume,
      guide: guide && !micOn,
      gap: item.mode === 'gap' ? { play: 1, mute: 1 } : null,
    })
    startedAt.current = ctx.currentTime
    track(
      'play_start',
      {
        bpm,
        mode: item.mode,
        guide: guide && !micOn,
        mic: micOn,
        latencyMs: latency.current,
        latencySource: attempt.current.latencySource,
        outputLatencyMs: Math.round((ctx.outputLatency || 0) * 1000),
        baseLatencyMs: Math.round((ctx.baseLatency || 0) * 1000),
        sampleRate: ctx.sampleRate,
        clickVolume: settings.clickVolume,
      },
      ex.id,
    )
    try {
      wakeLock.current = await navigator.wakeLock?.request('screen')
    } catch {
      /* not critical */
    }
    setPhase('playing')
    const loop = () => {
      const p = metro.current!.position()
      setPos({ n: p.n, index: p.n >= 0 ? p.index : -1, muted: p.muted })
      raf.current = requestAnimationFrame(loop)
    }
    loop()
  }

  function stop() {
    const m = metro.current!
    const stopTime = m.ctx.currentTime
    stopAll()
    const played = m.scheduled.filter((s) => s.n >= 0 && s.time <= stopTime)
    attempt.current.stopAt = Date.now()
    attempt.current.playedSec = Math.round(Math.max(0, stopTime - m.firstBeat) * 10) / 10
    attempt.current.loops = ex ? Math.floor(played.length / ex.steps.length) : 0
    let summary: TimingSummary | null = null
    if (micOn && ex) {
      const notes = played
        .filter((s) => s.time <= stopTime - 0.05)
        .filter((s) => ex.steps[s.index].some((h) => HANDS.includes(h.limb)))
      const hits = onsets.current.filter((o) => o >= m.firstBeat - 0.1)
      if (notes.length >= 4) {
        const window = matchWindow(m.stepDur)
        const result = analyze(
          notes.map((s) => s.time),
          hits,
          window,
        )
        summary = {
          ...result.summary,
          detail: {
            latencyMs: latency.current,
            latencySource: attempt.current.latencySource,
            windowMs: Math.round(window * 1000),
            micSensitivity: settings.micSensitivity,
            offsetsMs: result.offsetsMs.map(Math.round),
            byStep: groupNotes(
              notes.map((s) => s.index),
              result.perNote,
            ).map(({ key, ...g }) => ({ step: key, ...g })),
            onsetLevels: onsetLevels.current,
            byBar: groupNotes(
              notes.map((s) => s.bar),
              result.perNote,
            ).map(({ key, ...g }) => ({ bar: key, ...g, muted: notes.find((s) => s.bar === key)!.muted })),
          },
        }
        setTiming(summary)
      }
    }
    track(
      'play_stop',
      {
        bpm,
        playedSec: attempt.current.playedSec,
        loops: attempt.current.loops,
        bpmChanges: attempt.current.bpmChanges.length,
        timing: summary ? { ...summary, detail: undefined } : null,
      },
      ex?.id,
    )
    setPos({ n: -1, index: -1, muted: false })
    setPhase('rate')
  }

  function changeBpm(delta: number) {
    // Read from the ref: two quick taps can land before React re-renders
    const from = bpmRef.current
    const v = Math.max(30, Math.min(260, from + delta))
    bpmRef.current = v
    const m = metro.current
    const atSec =
      phase === 'playing' && m ? Math.round((m.ctx.currentTime - m.firstBeat) * 10) / 10 : null
    const change: BpmChange = { atSec, from, to: v }
    attempt.current.bpmChanges.push(change)
    track('bpm_change', { ...change, phase }, ex?.id)
    setBpm(v)
    m?.setBpm(v)
  }

  async function onRate(r: RatingName) {
    if (!ex || !item) return
    // The answers appear where Stop was: a double tap on Stop must not rate
    if (saving.current || Date.now() - Math.max(attempt.current.stopAt, movedAt.current) < 500) return
    saving.current = true
    try {
      const now = new Date()
      const durationSec = attempt.current.durationSec ?? Math.round(metro.current ? metro.current.ctx.currentTime - startedAt.current : 0)
      const a = attempt.current
      const ratedBpm = tempoPlayedLongest(a.startBpm, a.bpmChanges, a.playedSec)
      // Warm-ups count too: a warm-up on an exercise you haven't started starts it
      const updated = rate(card ?? newCard(ex, now), ex, r, ratedBpm, item.mode, now)
      await putCard(updated)
      let nextQueue = queue
      // A breakdown comes back once more at the end of today's session
      if (r === 'again' && item.mode !== 'warmup' && !requeued.current.has(ex.id)) {
        requeued.current.add(ex.id)
        nextQueue = [...queue, { exerciseId: ex.id, mode: 'review', bpm: updated.bpm }]
        setQueue(nextQueue)
      }
      const decideSec = Math.round((now.getTime() - a.stopAt) / 100) / 10
      const reviewId = await db.reviews.add({
        cardId: ex.id,
        at: now.getTime(),
        rating: r,
        bpm: ratedBpm,
        stopBpm: bpm,
        mode: item.mode,
        durationSec,
        timing: timing ?? undefined,
        sessionId: sessionId.current ?? undefined,
        plannedBpm: item.bpm,
        startBpm: a.startBpm,
        bpmChanges: a.bpmChanges,
        playedSec: a.playedSec,
        loops: a.loops,
        readySec: Math.round((a.startAt - a.readyAt) / 100) / 10,
        decideSec,
        guide: guide && !micOn,
        mic: micOn,
        revealed,
        queueIndex: idx,
      })
      track('rate', { rating: r, bpm: ratedBpm, stopBpm: bpm, mode: item.mode, decideSec, requeued: r === 'again' && item.mode !== 'warmup' }, ex.id)
      setLast({
        ...here(),
        rating: r,
        nextBpm: updated.bpm,
        attempt: { ...a, durationSec },
        before: { cardId: ex.id, card, reviewId, maxUnlocked },
      })
      advance(done + 1, nextQueue)
    } finally {
      saving.current = false
    }
  }

  /** Where the session is now, for Undo to come back to */
  function here() {
    return { title: exerciseTitle(ex!, t), exerciseId: ex!.id, idx, queue, done, bpm, revealed, timing, live, attempt: { ...attempt.current } }
  }

  /** Takes back the last answer or skip. After an answer the question is there again; the pattern was already played. */
  async function undo() {
    // The line appears where the answers were: a double tap on one must not take it back
    if (!last || saving.current || Date.now() - movedAt.current < 500) return
    saving.current = true
    try {
      if (last.before) {
        await undoReview(last.before)
        if (last.queue.length < queue.length) requeued.current.delete(last.exerciseId)
      }
      track('undo', { what: last.before ? 'rate' : 'skip', rating: last.rating, index: last.idx }, last.exerciseId)
      if (sessionId.current) db.sessions.update(sessionId.current, { itemsDone: last.done })
      restoring.current = last.idx !== idx
      attempt.current = last.attempt
      setQueue(last.queue)
      setIdx(last.idx)
      setDone(last.done)
      setBpm(last.bpm)
      setRevealed(last.revealed)
      setTiming(last.timing)
      setLive(last.live)
      setPhase(last.before ? 'rate' : 'ready')
      setLast(null)
      movedAt.current = Date.now()
    } finally {
      saving.current = false
    }
  }

  function advance(doneCount: number, queue: PlanItem[]) {
    movedAt.current = Date.now()
    setDone(doneCount)
    if (sessionId.current) db.sessions.update(sessionId.current, { itemsDone: doneCount, endedAt: Date.now() })
    const next = idx + 1
    if (next >= queue.length) {
      track('session_end', {
        reason: 'completed',
        itemsDone: doneCount,
        queueLength: queue.length,
        minutes: Math.round((Date.now() - sessionStart.current) / 6000) / 10,
      })
      setPhase('done')
      refresh()
      return
    }
    setIdx(next)
    setBpm(queue[next].bpm)
    setRevealed(false)
    setTiming(null)
    setLive([])
    setPhase('ready')
  }

  function skip() {
    track('item_skip', { index: idx, mode: item?.mode, readySec: Math.round((Date.now() - attempt.current.readyAt) / 1000) }, item?.exerciseId)
    setLast(here())
    advance(done, queue)
  }

  function endSession() {
    track('session_end', {
      reason: 'ended_early',
      itemsDone: done,
      index: idx,
      queueLength: queue.length,
      phase,
      minutes: Math.round((Date.now() - sessionStart.current) / 6000) / 10,
    })
    stopAll()
    if (sessionId.current) db.sessions.update(sessionId.current, { itemsDone: done, endedAt: Date.now() })
    refresh()
    onExit()
  }

  const undoLine = last && (
    <div className="box undo">
      <span>
        <b>{t(last.rating ? 'player.rated' : 'player.skipped', { title: last.title, rating: last.rating ? t(`player.${last.rating}`) : '' })}</b>
        {last.nextBpm !== undefined && <small>{t('player.nextTempo', { n: last.nextBpm })}</small>}
      </span>
      <button onClick={undo}>{t('player.undo')}</button>
    </div>
  )

  if (phase === 'done' || !ex || !item) {
    const minutes = Math.max(1, Math.round((Date.now() - sessionStart.current) / 60000))
    return (
      <div className="screen done-screen">
        <header className="top" />
        <section className="hello">
          <Octopus cue />
          <h1>{t('player.done')}</h1>
          <p className="muted">{t(done === 1 ? 'player.doneOne' : 'player.doneBody', { n: done, m: minutes })}</p>
        </section>
        <footer className="dock">
          {undoLine}
          <button className="btn primary" onClick={onExit}>
            {t('player.home')}
          </button>
        </footer>
      </div>
    )
  }

  // Read from the drum stool: two lines per bar on an upright phone, when they fit above the tempo bar
  const split = upright && limbsUsed(ex).length * ex.bars <= (innerHeight > 850 ? 4 : 3)
  const subtitle = exerciseSubtitle(ex, t)
  const ratedPreview =
    phase === 'rate'
      ? tempoPlayedLongest(attempt.current.startBpm, attempt.current.bpmChanges, attempt.current.playedSec)
      : bpm
  const modeHint = t(`mode.${item.mode}.hint` as Parameters<typeof t>[0])

  return (
    <div className={`screen player phase-${phase}`} ref={screen}>
      <header className="top">
        <button className="round" onClick={endSession} aria-label={t('player.end')}>
          <Icon name="x" />
        </button>
        <ModeTile mode={item.mode} />
        <div className="where" key={idx}>
          <h1>{exerciseTitle(ex, t)}</h1>
          <p>
            {t(`mode.${item.mode}` as Parameters<typeof t>[0])}, {t('player.of', { i: idx + 1, n: queue.length })}
          </p>
        </div>
        {phase === 'ready' && (
          <button className="round" onClick={skip} aria-label={t('player.skip')}>
            <Icon name="skip-forward" />
          </button>
        )}
      </header>

      <section className={`ex-head ${undoLine && tight && phase === 'ready' ? 'under' : ''}`} key={`head-${idx}`}>
        {phase === 'ready' && tight && undoLine}
        {subtitle && <p>+ {subtitle}</p>}
        <p className="muted">{modeHint}</p>
      </section>

      <section className={`pattern ${pos.muted ? 'silent' : ''}`} key={`pattern-${idx}`}>
        {hidden ? (
          <button className="hidden-grid" onClick={() => {
              setRevealed(true)
              track('reveal', { atStep: pos.n, phase, mode: item.mode }, ex.id)
            }}>
            <span>{t('player.hidden')}</span>
            <span className="btn">{t('player.reveal')}</span>
          </button>
        ) : (
          <LimbGrid exercise={ex} active={pos.index} split={split} />
        )}
        <p className="grid-note">
          <span className="sticking">{hidden ? '' : stickingText(ex, settings.lang)}</span>
          <span>
            {pos.muted
              ? t('player.silent')
              : phase === 'playing' && pos.n < 0
                ? `${t('player.countIn')}…`
                : ex.bookPage
                  ? t('player.book', { n: ex.bookPage })
                  : ''}
          </span>
        </p>
      </section>

      {micOn && (phase === 'playing' || phase === 'rate') && (
        <section className="timing">
          {!(timing && !isReliable(timing)) && <TimingStrip offsets={live} />}
          {timing && isReliable(timing) && (
            <p className="small mono">
              {t('player.timing', { mean: timing.meanMs, sd: timing.sdMs, missed: timing.missed, extra: timing.extra })}
            </p>
          )}
          {timing && !isReliable(timing) && (
            <div className="mic-warning small">
              <p>
                {timing.matched / Math.max(1, timing.matched + timing.missed) < 0.8
                  ? t('player.micUnreliable', {
                      pct: Math.round((timing.matched / Math.max(1, timing.matched + timing.missed)) * 100),
                    })
                  : t('player.micNoisy', { n: timing.extra })}
              </p>
              <p className="muted">{t('player.micFix')}</p>
            </div>
          )}
          {ex.steps.some((s) => s.some((h) => !HANDS.includes(h.limb))) && (
            <p className="muted small">{t('player.micHands')}</p>
          )}
        </section>
      )}
      {micOn && phase === 'ready' && settings.latencyMs === null && (
        <p className="mic-warning small">{t('player.micUncalibrated')}</p>
      )}
      {micError && <p className="error small">{t('player.micError', { msg: micError })}</p>}

      {phase === 'ready' && (
        <div className="toggles">
          <button
            className="btn"
            aria-pressed={guide && !micOn}
            disabled={micOn}
            onClick={() => {
              setGuide(!guide)
              track('toggle', { name: 'guide', value: !guide }, ex.id)
            }}
          >
            <Icon name="volume-2" />
            {t('player.guide')}
          </button>
          <button
            className="btn"
            aria-pressed={micOn}
            onClick={() => {
              setMicOn(!micOn)
              track('toggle', { name: 'mic', value: !micOn }, ex.id)
            }}
          >
            <Icon name="mic" />
            {t('player.mic')}
          </button>
        </div>
      )}

      <footer className="dock">
        {phase === 'ready' && !tight && undoLine}
        {phase === 'rate' ? (
          <div className="box ask">
            <h2>{t('player.rateAt', { n: ratedPreview })}</h2>
            {ratedPreview !== bpm && <p className="muted small">{t('player.ratedAt', { n: ratedPreview })}</p>}
            <div className="choices">
              {RATINGS.map((r) => (
                <button key={r} className="rate" onClick={() => onRate(r)}>
                  <b>{t(`player.${r}`)}</b>
                  <small>{t(`player.${r}.hint`)}</small>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="halo">
            <i ref={light} />
            <div className="box composer">
              <button className="round" onClick={() => changeBpm(-4)} aria-label="-4 BPM">
                <Icon name="minus" />
              </button>
              <p className="bpm">
                <span>
                  <strong>{bpm}</strong> {t('player.bpm')}
                </span>
                <small>
                  {t('player.target', { n: ex.targetBpm })}
                  {card?.bestCleanBpm ? `, ${t('player.best', { n: card.bestCleanBpm })}` : ''}
                </small>
              </p>
              <button className="round" onClick={() => changeBpm(4)} aria-label="+4 BPM">
                <Icon name="plus" />
              </button>
              {phase === 'ready' ? (
                <button className="go" onClick={start} aria-label={t('player.startAt', { n: bpm })}>
                  <span>
                    <Icon name="play" />
                  </span>
                </button>
              ) : (
                <button className="go stop" onClick={stop} aria-label={t('player.stop')}>
                  <span>
                    <Icon name="square" />
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </footer>
    </div>
  )
}
