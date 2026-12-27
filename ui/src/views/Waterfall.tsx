import { type KeyboardEvent, useEffect } from 'react'
import type { Log } from '../api'
import { colorOf } from '../colors'
import { duration, plain } from '../format'
import { type Range, type VisibleRow, failed, levelOf, msBetween, ticks } from '../model'

const ROOM = 14 // percent of the width that a time beside a bar needs

type Props = {
  rows: VisibleRow[]
  startNs: string
  range: Range
  logs: Log[]
  chosen: string
  /** Undefined: nothing is searched. */
  found: ReadonlySet<string> | undefined
  onChoose: (span: string) => void
  onFold: (span: string, folded: boolean) => void
}

function Bar({ row, range, startNs, logs }: { row: VisibleRow; range: Range; startNs: string; logs: Log[] }) {
  const part = (ms: number) => ((ms - range.from) / (range.to - range.from)) * 100
  const [from, to] = [part(row.offsetMs), part(row.offsetMs + row.ms)]
  const [left, right] = [Math.min(100, Math.max(0, from)), Math.min(100, Math.max(0, to))]
  const place = to < 0 || from > 100 ? 'none' : 100 - right >= ROOM ? 'after' : left >= ROOM ? 'before' : 'inside'
  const label = { none: undefined, after: { left: `${right}%` }, before: { right: `${100 - left}%` }, inside: { right: `${100 - right}%` } }[place]
  return (
    <span className="track">
      {place !== 'none' && <i className="span-bar" style={{ left: `${left}%`, width: `${right - left}%`, background: colorOf(row.span.service) }} />}
      {logs.map((log, i) => {
        const x = part(msBetween(startNs, log.time_ns))
        const level = levelOf(log.severity)
        const bad = level === 'error' || level === 'fatal'
        return x >= 0 && x <= 100 && <i key={i} className={`log-mark${bad ? ' bad' : ''}`} style={{ left: `${x}%` }} title={plain(log.body)} />
      })}
      {label && <span className={`time ${place}`} style={label}>{duration(row.ms)}</span>}
    </span>
  )
}

export function Waterfall({ rows, startNs, range, logs, chosen, found, onChoose, onFold }: Props) {
  useEffect(() => {
    if (chosen) document.getElementById(`span-${chosen}`)?.scrollIntoView({ block: 'nearest' })
  }, [chosen])
  const logsOf = Map.groupBy(logs, (l) => l.span_id)
  const index = rows.findIndex((r) => r.span.span_id === chosen)
  const go = (row: VisibleRow | undefined) => row && onChoose(row.span.span_id)
  const parent = () => rows.slice(0, index).findLast((r) => r.depth < (rows[index]?.depth ?? 0))
  const keys: Record<string, () => void> = {
    ArrowDown: () => go(rows[index + 1]),
    ArrowUp: () => go(rows[Math.max(0, index - 1)]),
    ArrowRight: () => (rows[index]?.hidden ? onFold(chosen, false) : go(rows[index + 1])),
    ArrowLeft: () => (rows[index]?.children && !rows[index].hidden ? onFold(chosen, true) : go(parent())),
    Escape: () => onChoose(''),
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const act = keys[e.key]
    if (!act) return
    e.preventDefault()
    act()
  }
  const lines = ticks(range, 4).map((ms) => ({ ms, left: `${((ms - range.from) / (range.to - range.from)) * 100}%` }))
  return (
    <div className="waterfall">
      <div className="row ruler" aria-hidden>
        <span>Span</span>
        <span className="track">{lines.map((l) => <span key={l.ms} className="tick" style={{ left: l.left }}>{duration(l.ms)}</span>)}</span>
      </div>
      <div className="rows" role="tree" aria-label="Spans" tabIndex={0} onKeyDown={onKeyDown} aria-activedescendant={index >= 0 ? `span-${chosen}` : undefined}>
        <div className="row grid" aria-hidden>
          <span />
          <span className="track">{lines.map((l) => <i key={l.ms} style={{ left: l.left }} />)}</span>
        </div>
        {rows.map((row) => {
          const { span, depth, children, hidden, hiddenFailed } = row
          const id = span.span_id
          return (
            <div
              key={id}
              id={`span-${id}`}
              role="treeitem"
              aria-level={depth + 1}
              aria-selected={id === chosen}
              aria-expanded={children > 0 ? hidden === 0 : undefined}
              className={`row${found && !found.has(id) ? ' other' : ''}`}
              onClick={() => onChoose(id)}
            >
              <span className="name">
                <span className="indent" style={{ width: Math.min(depth, 16) * 14 }} />
                {children > 0 ? (
                  <button tabIndex={-1} aria-label={hidden ? 'Unfold' : 'Fold'} onClick={(e) => { e.stopPropagation(); onFold(id, hidden === 0) }}>
                    {hidden ? `+${hidden}` : '−'}
                  </button>
                ) : (
                  <span className="leaf" />
                )}
                <i className="service" style={{ background: colorOf(span.service) }} />
                {(failed(span) || hiddenFailed > 0) && (
                  <span className="dot critical" role="img" aria-label={failed(span) ? 'failed' : 'failed inside'}>✕</span>
                )}
                <span className="text">{span.name || '(no name)'} <small>{span.service}</small></span>
              </span>
              <Bar row={row} range={range} startNs={startNs} logs={logsOf.get(id) ?? []} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
