import { limbsUsed, stepsPerBar } from '../model/exercise'
import type { Exercise } from '../model/exercise'
import { useApp } from '../state'

/** Counting syllables per subdivision. */
const COUNTS: Record<number, string[]> = {
  2: ['', '&'],
  3: ['', 't', 'l'],
  4: ['', 'e', '&', 'a'],
}

interface Props {
  exercise: Exercise
  /** Index into exercise.steps to highlight, or -1 */
  active?: number
  compact?: boolean
  /** Break each bar into two lines, so the notes are twice as big */
  split?: boolean
}

/**
 * One row per limb (RH, LH, RF, LF from top), like the book's notation:
 * hands above the dashed line, feet below. Each bar gets its own line.
 * Right is solid, left is a ring, and an accent is a bigger note.
 */
export function LimbGrid({ exercise: ex, active = -1, compact = false, split = false }: Props) {
  const { t } = useApp()
  const rows = limbsUsed(ex)
  const canSplit = split && ex.beatsPerBar % 2 === 0 && stepsPerBar(ex) > 6
  const beats = canSplit ? ex.beatsPerBar / 2 : ex.beatsPerBar
  const perBar = beats * ex.subdivision
  const lines = canSplit ? ex.bars * 2 : ex.bars
  const labelW = 30
  const cell = compact ? 18 : 22
  // Two hands leave room for taller rows
  const rowH = compact ? 18 : canSplit && rows.length <= 2 ? 36 : 26
  const countH = compact ? 0 : 16
  const barGap = compact ? 6 : 12
  const barH = countH + rows.length * rowH
  const width = labelW + perBar * cell
  const height = lines * barH + (lines - 1) * barGap
  const r = compact ? 4 : 5.5
  const handsRows = rows.filter((l) => l === 'RH' || l === 'LH').length

  return (
    <svg
      className="limb-grid"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ex.label}
      style={{ maxWidth: compact ? width * 1.2 : undefined }}
    >
      {Array.from({ length: lines }, (_, bar) => {
        const y0 = bar * (barH + barGap)
        const gridTop = y0 + countH
        return (
          <g key={bar}>
            {active >= 0 && Math.floor(active / perBar) === bar && (
              <rect
                className="playhead"
                x={labelW + (active % perBar) * cell}
                y={y0}
                width={cell}
                height={barH}
                rx={4}
              />
            )}
            {!compact &&
              Array.from({ length: perBar }, (_, i) => {
                const sub = i % ex.subdivision
                const text = sub === 0 ? String(((bar * beats) % ex.beatsPerBar) + i / ex.subdivision + 1) : COUNTS[ex.subdivision]?.[sub] ?? ''
                return (
                  <text
                    key={i}
                    x={labelW + i * cell + cell / 2}
                    y={y0 + 11}
                    className={sub === 0 || active === bar * perBar + i ? 'count beat' : 'count'}
                    textAnchor="middle"
                  >
                    {text}
                  </text>
                )
              })}
            {Array.from({ length: beats + 1 }, (_, b) => (
              <line
                key={b}
                className={b === 0 || b === beats ? 'barline' : 'beatline'}
                x1={labelW + b * ex.subdivision * cell}
                x2={labelW + b * ex.subdivision * cell}
                y1={gridTop}
                y2={gridTop + rows.length * rowH}
              />
            ))}
            {handsRows > 0 && handsRows < rows.length && (
              <line
                className="divider"
                x1={labelW}
                x2={width}
                y1={gridTop + handsRows * rowH}
                y2={gridTop + handsRows * rowH}
              />
            )}
            {rows.map((limb, ri) => {
              const cy = gridTop + ri * rowH + rowH / 2
              return (
                <g key={limb}>
                  <text x={0} y={cy + 4} className="limb-label">
                    {t(`limb.${limb}`)}
                  </text>
                  {Array.from({ length: perBar }, (_, i) => {
                    const step = ex.steps[bar * perBar + i]
                    const hit = step.find((h) => h.limb === limb)
                    const cx = labelW + i * cell + cell / 2
                    if (!hit) return <circle key={i} cx={cx} cy={cy} r={1.5} className="rest" />
                    const rr = hit.accent ? r + (compact ? 2 : 3.5) : r
                    const now = active === bar * perBar + i ? ' now' : ''
                    if (hit.cymbal) {
                      return (
                        <g key={i} className={`note cymbal${now}`}>
                          <line x1={cx - rr * 0.8} y1={cy - rr * 0.8} x2={cx + rr * 0.8} y2={cy + rr * 0.8} />
                          <line x1={cx - rr * 0.8} y1={cy + rr * 0.8} x2={cx + rr * 0.8} y2={cy - rr * 0.8} />
                        </g>
                      )
                    }
                    const right = limb === 'RH' || limb === 'RF'
                    // The ring's stroke sits inside the same outline as the solid note
                    return (
                      <circle key={i} cx={cx} cy={cy} r={right ? rr : rr - 1} className={`note ${right ? 'solid' : 'ring'}${now}`} />
                    )
                  })}
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}
