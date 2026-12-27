import type { ReactNode } from 'react'
import type { CriticalStep, Log } from '../api'
import { colorOf } from '../colors'
import { duration, percent, plain, time } from '../format'
import { type Row, failed, msBetween, msOfNs } from '../model'
import { Badge, Note } from '../parts'
import { traceLink, viewLink } from '../route'
import { LogList } from './Logs'

/** OpenTelemetry's numbers. */
const KINDS = ['', 'internal', 'server', 'client', 'producer', 'consumer']

const Facts = ({ of }: { of: Record<string, ReactNode> }) => (
  <dl className="facts">
    {Object.entries(of).map(([name, value]) => value !== '' && <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
  </dl>
)

/** A chosen span. */
export function SpanSide({ row, logs, onZoom, onClose }: { row: Row; logs: Log[]; onZoom: () => void; onClose: () => void }) {
  const { span, ms, selfMs, offsetMs } = row
  return (
    <aside className="side" aria-label="Chosen span">
      <div className="side-head">
        <h2>{span.name || '(no name)'}</h2>
        <button onClick={onZoom}>Zoom</button>
        <button onClick={onClose} aria-label="Close">✕</button>
      </div>
      <p className="chips">
        <span><i style={{ background: colorOf(span.service) }} />{span.service || '(no name)'}</span>
        {failed(span) && <Badge of="failed" />}
      </p>
      {span.status_message && <p>{span.status_message}</p>}
      <Facts
        of={{
          Took: duration(ms),
          'Without children': `${duration(selfMs)} (${percent(selfMs, ms)})`,
          'Starts after': duration(offsetMs),
          Started: time(msOfNs(span.start_ns)),
          Kind: KINDS[span.kind] ?? '',
          Id: <code>{span.span_id}</code>,
        }}
      />
      <h3>Attributes</h3>
      {span.attributes.length === 0 && <Note>None</Note>}
      <dl className="attributes">
        {span.attributes.map((a, i) => (
          <div key={i}>
            <dt>{a.key}</dt>
            <dd>
              {plain(a.value)}{' '}
              <a href={viewLink('traces', { since: '24h', where: `${a.key}=${plain(a.value)}` })}>Find same</a>
            </dd>
          </div>
        ))}
      </dl>
      <h3>Logs of this span</h3>
      {logs.length === 0 ? <Note>None</Note> : <LogList logs={logs} more={false} />}
    </aside>
  )
}

/** Nothing is chosen: the trace as a whole. */
export function TraceSide({ trace, steps, logs, moreLogs }: { trace: string; steps: CriticalStep[]; logs: Log[]; moreLogs: boolean }) {
  const all = steps.reduce((sum, s) => sum + msBetween('0', s.self_ns), 0)
  const services = [...Map.groupBy(steps, (s) => s.service)].map(([name, own]) => ({ name, ms: own.reduce((sum, s) => sum + msBetween('0', s.self_ns), 0) }))
  return (
    <aside className="side" aria-label="Whole trace">
      {steps.length > 0 && (
        <>
          <h2>Where the time went</h2>
          <div className="shares">
            {services.map((s) => <i key={s.name} style={{ flexGrow: s.ms, background: colorOf(s.name) }} />)}
          </div>
          <p className="chips">
            {services.map((s) => <span key={s.name}><i style={{ background: colorOf(s.name) }} />{s.name || '(no name)'} <small>{percent(s.ms, all)}</small></span>)}
          </p>
          <ol className="steps">
            {steps.slice(0, 6).map((s) => (
              <li key={s.span_id}>
                <a href={traceLink(trace, s.span_id)}>{s.name || '(no name)'}</a>
                <span className="number">{duration(msBetween('0', s.self_ns))}</span>
                <span className="number">{s.share}</span>
              </li>
            ))}
          </ol>
          <Note>Only the time that the whole trace waited for. To make it faster, begin at the top.</Note>
        </>
      )}
      <h2>Logs of this trace</h2>
      {logs.length === 0 ? <Note>None</Note> : <LogList logs={logs} more={moreLogs} />}
    </aside>
  )
}
