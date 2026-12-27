import type { Log, Params } from '../api'
import { plain, time } from '../format'
import { levelOf, msOfNs } from '../model'
import { Attributes, Badge, Note, Show } from '../parts'
import { traceLink } from '../route'
import { useApi } from '../useApi'

function Line({ log }: { log: Log }) {
  const level = levelOf(log.severity)
  return (
    <details className="log">
      <summary>
        <time>{time(msOfNs(log.time_ns))}</time>
        <span>{level && <Badge of={level} />}</span>
        <span className="who">{log.service}</span>
        <span className="body">{plain(log.body)}</span>
      </summary>
      <pre>{plain(log.body)}</pre>
      {log.trace_id && <a href={traceLink(log.trace_id)}>Open the trace</a>}
      <Attributes of={log.attributes} />
    </details>
  )
}

export function Logs({ filters }: { filters: Params }) {
  return (
    <Show result={useApi('logs', filters)}>
      {({ logs, more }) => {
        const newest = logs.toSorted((a, b) => (BigInt(b.time_ns) > BigInt(a.time_ns) ? 1 : -1))
        if (newest.length === 0) return <Note>No logs match.</Note>
        const seen = new Map<string, number>()
        return (
          <>
            {newest.map((log) => {
              // The same line can come twice, so its number makes the key unique.
              const name = `${log.time_ns} ${log.service} ${log.span_id} ${plain(log.body)}`
              const n = seen.get(name) ?? 0
              seen.set(name, n + 1)
              return <Line key={`${name} ${n}`} log={log} />
            })}
            {more && <Note>There are more. Only the newest {newest.length} are shown; use the filters.</Note>}
          </>
        )
      }}
    </Show>
  )
}
