import { type MouseEvent, useState } from 'react'
import type { Params } from '../api'
import { colorOf } from '../colors'
import { duration, time } from '../format'
import { type Trace, decades, groupTraces, msOfNs } from '../model'
import { Badge, Note, Show, Table } from '../parts'
import { traceLink } from '../route'
import { useApi } from '../useApi'

type Sort = 'newest' | 'slowest' | 'most spans'
const SORTS: Record<Sort, (a: Trace, b: Trace) => number> = {
  newest: () => 0, // They come like this.
  slowest: (a, b) => b.ms - a.ms,
  'most spans': (a, b) => b.spans - a.spans,
}

const took = (t: Trace) => `${t.partial ? '≥ ' : ''}${duration(t.ms)}`

/** Each trace is a dot: when it began, and how long it took. */
function Dots({ traces }: { traces: Trace[] }) {
  const [near, setNear] = useState<string>()
  const times = traces.map((t) => msOfNs(t.first.start_ns))
  const [first, last] = [Math.min(...times), Math.max(...times)]
  const { from, to } = decades(traces.map((t) => t.ms))
  const dots = traces.map((trace, i) => ({
    trace,
    x: last === first ? 50 : (((times[i] ?? first) - first) / (last - first)) * 100,
    y: Math.min(100, Math.max(0, ((Math.log10(Math.max(trace.ms, 1e-9)) - from) / (to - from)) * 100)),
  }))
  const nearest = (e: MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    let [best, distance] = [undefined as string | undefined, 24]
    for (const { trace, x, y } of dots) {
      const d = Math.hypot(e.clientX - box.left - (x / 100) * box.width, box.bottom - e.clientY - (y / 100) * box.height)
      if (d < distance) [best, distance] = [trace.id, d]
    }
    return best
  }
  const open = (e: MouseEvent) => {
    const id = nearest(e)
    if (id) location.hash = traceLink(id)
  }
  const shown = dots.find((d) => d.trace.id === near)
  return (
    <figure className="dots">
      <figcaption className="legend">
        Time taken by each trace <i className="round ok" /> succeeded <i className="turned bad" /> failed
      </figcaption>
      <div className="plot" data-near={shown ? '' : undefined} onMouseMove={(e) => setNear(nearest(e))} onMouseLeave={() => setNear(undefined)} onClick={open}>
        {Array.from({ length: to - from + 1 }, (_, i) => (
          <div key={i} className="gridline" style={{ bottom: `${(i / (to - from)) * 100}%` }}>
            <span>{duration(10 ** (from + i))}</span>
          </div>
        ))}
        {dots.map(({ trace, x, y }) => (
          <i key={trace.id} className={`${trace.failed ? 'turned bad' : 'round ok'}${trace.id === near ? ' near' : ''}`} style={{ left: `${x}%`, bottom: `${y}%` }} />
        ))}
        {shown && (
          <div className={`tip ${shown.x > 50 ? 'to-left' : 'to-right'}`} style={{ left: `${shown.x}%`, bottom: `${Math.min(shown.y, 70)}%` }}>
            <b>{shown.trace.first.name}</b> {took(shown.trace)}
            <br />
            {time(msOfNs(shown.trace.first.start_ns))} · {shown.trace.failed ? `${shown.trace.failed} failed` : 'succeeded'}
          </div>
        )}
      </div>
      <div className="ends"><span>{time(first)}</span><span>{time(last)}</span></div>
    </figure>
  )
}

function TraceRow({ trace: t, slowest }: { trace: Trace; slowest: number }) {
  return (
    <tr>
      <td>
        <a href={traceLink(t.id)}>{t.first.name || '(no name)'}</a>
        <div className="under">{time(msOfNs(t.first.start_ns))} · {t.id.slice(0, 8)}{t.partial && ' · partial'}</div>
      </td>
      <td>
        <span className="chips">
          {t.services.map((s) => (
            <span key={s.name}><i style={{ background: colorOf(s.name) }} />{s.name || '(no name)'} <small>{s.spans}</small></span>
          ))}
        </span>
      </td>
      <td>{t.failed > 0 && <Badge of="failed" />}</td>
      <td className="took">
        <span className="number">{took(t)}</span>
        <span className="meter"><i style={{ width: `${slowest === 0 ? 0 : (t.ms / slowest) * 100}%` }} /></span>
      </td>
    </tr>
  )
}

export function Traces({ filters }: { filters: Params }) {
  const [sort, setSort] = useState<Sort>('newest')
  return (
    <Show result={useApi('spans', { ...filters, limit: '1000' })}>
      {({ spans, more }) => {
        const traces = groupTraces(spans)
        const slowest = Math.max(0, ...traces.map((t) => t.ms))
        return (
          <>
            {traces.length > 0 && <Dots traces={traces} />}
            <div className="bar">
              <span>{traces.length} traces</span>
              <label>
                Sort by{' '}
                <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  {Object.keys(SORTS).map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
            </div>
            <Table empty="No traces match." head={['Trace', 'Services and spans', '', 'Took']}>
              {traces.toSorted(SORTS[sort]).map((t) => <TraceRow key={t.id} trace={t} slowest={slowest} />)}
            </Table>
            <Note>
              {more && `Made of the newest ${spans.length} spans; there are more. `}
              Spans and time count only what matches the filters. “Partial” means that the first span is not among them. Open a trace to see all of it.
            </Note>
          </>
        )
      }}
    </Show>
  )
}
