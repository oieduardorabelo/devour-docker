import { duration, time } from '../format'
import { failed, msOfNs, timeline } from '../model'
import { Attributes, Badge, Note, Show } from '../parts'
import { useApi } from '../useApi'
import { Logs } from './Logs'

export function TracePage({ trace }: { trace: string }) {
  return (
    <Show result={useApi('spans', { trace, limit: '1000' })}>
      {({ spans, more }) => {
        const { rows, totalMs } = timeline(spans)
        const first = rows[0]
        if (!first) return <Note>This trace is not stored here.</Note>
        const part = (ms: number) => `${totalMs === 0 ? 0 : (ms / totalMs) * 100}%`
        return (
          <>
            <h2>{first.span.name}</h2>
            <Note>
              {time(msOfNs(first.span.start_ns))} · {duration(totalMs)} · {rows.length} spans · {trace}
            </Note>
            {rows.map(({ span, depth, offsetMs, ms }) => (
              <details className="span" key={span.span_id}>
                <summary>
                  <span className="name" style={{ paddingLeft: Math.min(depth, 12) * 14 }}>
                    {span.name} <small>{span.service}</small>
                  </span>
                  <span className="track">
                    <i className={failed(span) ? 'bad' : 'ok'} style={{ left: part(offsetMs), width: part(ms) }} />
                  </span>
                  <span className="number">{duration(ms)}</span>
                  <span>{failed(span) && <Badge of="failed" />}</span>
                </summary>
                <p>
                  Starts after {duration(offsetMs)}, takes {duration(ms)}. {span.status_message}
                </p>
                <Attributes of={span.attributes} />
              </details>
            ))}
            {more && <Note>Only {rows.length} spans are shown.</Note>}
            <h2>Logs of this trace</h2>
            <Logs filters={{ trace }} />
          </>
        )
      }}
    </Show>
  )
}
