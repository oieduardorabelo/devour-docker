import { useState } from 'react'
import type { CriticalStep, Span } from '../api'
import { colorOf } from '../colors'
import { count, duration, time } from '../format'
import { type Range, failed, matches, msOfNs, timeline, unfolded } from '../model'
import { Badge, Note, Show } from '../parts'
import { traceLink } from '../route'
import { useApi } from '../useApi'
import { Overview } from './Overview'
import { SpanSide, TraceSide } from './TraceSide'
import { Waterfall } from './Waterfall'

export function TracePage({ trace, chosen }: { trace: string; chosen: string }) {
  return (
    <Show result={useApi('spans', { trace, limit: '1000' })}>
      {({ spans, more, critical_path }) =>
        spans.length === 0 ? <Note>This trace is not stored here.</Note> : <Loaded trace={trace} chosen={chosen} spans={spans} more={more} steps={critical_path ?? []} />
      }
    </Show>
  )
}

function Loaded({ trace, chosen, spans, more, steps }: { trace: string; chosen: string; spans: Span[]; more: boolean; steps: CriticalStep[] }) {
  const [zoom, setZoom] = useState<Range>()
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set())
  const [text, setText] = useState('')
  const answer = useApi('logs', { trace, limit: '1000' })
  const { logs, more: moreLogs } = answer.state === 'ready' ? answer.data : { logs: [], more: false }

  const { rows, startNs, totalMs: exact } = timeline(spans)
  const totalMs = Math.max(exact, 0.001) // So that nothing is divided by zero.
  const range = zoom ?? { from: 0, to: totalMs }
  const first = rows[0]!.span
  const chosenRow = rows.find((r) => r.span.span_id === chosen)
  const services = [...Map.groupBy(rows, (r) => r.span.service)]
  const bad = spans.filter(failed).length
  const found = text ? rows.filter((r) => matches(r.span, text)).map((r) => r.span.span_id) : undefined

  // Not a new entry in the history for each span.
  const choose = (span: string) => location.replace(traceLink(trace, span))
  const chooseHidden = (span: string) => {
    setFolded(new Set())
    choose(span)
  }
  const fold = (span: string, yes: boolean) => {
    const next = new Set(folded)
    if (yes) next.add(span)
    else next.delete(span)
    setFolded(next)
  }
  const parents = rows.filter((r) => r.children > 0).map((r) => r.span.span_id)

  return (
    <>
      <div className="trace-head">
        <h1>{first.name || '(no name)'} <small>{first.service}</small></h1>
        {bad > 0 && <Badge of="failed" />}
        <span className="note">{time(msOfNs(first.start_ns))} · <code>{trace}</code></span>
      </div>
      <dl className="tiles">
        <div><dt>Took</dt><dd>{duration(exact)}</dd></div>
        <div><dt>Spans</dt><dd>{count(rows.length)}</dd></div>
        <div><dt>Failed</dt><dd>{count(bad)}</dd></div>
        <div><dt>Services</dt><dd>{count(services.length)}</dd></div>
        <div><dt>Levels deep</dt><dd>{Math.max(...rows.map((r) => r.depth)) + 1}</dd></div>
      </dl>
      <Overview rows={rows} totalMs={totalMs} range={range} onRange={setZoom} />
      <div className="bar">
        <span className="chips">
          {services.map(([name, own]) => <span key={name}><i style={{ background: colorOf(name) }} />{name || '(no name)'} <small>{own.length}</small></span>)}
          {logs.length > 0 && <span><i className="round log-key" />log</span>}
        </span>
        <input
          type="search"
          placeholder="Find in this trace"
          aria-label="Find in this trace"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !found?.length) return
            chooseHidden(found[(found.indexOf(chosen) + 1) % found.length]!)
          }}
        />
        {found && <span aria-live="polite">{found.length} found{found.length > 0 && ', Enter for the next'}</span>}
        <button onClick={() => setFolded(new Set(folded.size ? [] : parents))}>{folded.size ? 'Unfold all' : 'Fold all'}</button>
        {zoom && <button onClick={() => setZoom(undefined)}>Reset zoom</button>}
      </div>
      <div className="trace">
        <Waterfall
          rows={unfolded(rows, folded)}
          startNs={startNs}
          range={range}
          logs={logs}
          chosen={chosen}
          found={found && new Set(found)}
          onChoose={choose}
          onFold={fold}
        />
        {chosenRow ? (
          <SpanSide
            row={chosenRow}
            logs={logs.filter((l) => l.span_id === chosen)}
            onZoom={() => setZoom({ from: chosenRow.offsetMs, to: chosenRow.offsetMs + Math.max(chosenRow.ms, 0.001) })}
            onClose={() => choose('')}
          />
        ) : (
          <TraceSide trace={trace} steps={steps} logs={logs} moreLogs={moreLogs} />
        )}
      </div>
      {more && <Note>Only {rows.length} spans are shown.</Note>}
    </>
  )
}
