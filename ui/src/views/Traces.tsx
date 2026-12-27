import type { Params } from '../api'
import { duration, time } from '../format'
import { groupTraces, msOfNs } from '../model'
import { Badge, Note, Show, Table } from '../parts'
import { traceLink } from '../route'
import { useApi } from '../useApi'

export function Traces({ filters }: { filters: Params }) {
  return (
    <Show result={useApi('spans', { ...filters, limit: '1000' })}>
      {({ spans, more }) => (
        <>
          <Table empty="No traces match." head={['Started', 'Trace', 'Services', '', { number: 'Spans found' }, { number: 'Took' }]}>
            {groupTraces(spans).map((t) => (
              <tr key={t.id}>
                <td>{time(msOfNs(t.first.start_ns))}</td>
                <td><a href={traceLink(t.id)}>{t.first.name || '(no name)'}</a></td>
                <td>{t.services.join(', ')}</td>
                <td>{t.failed > 0 && <Badge of="failed" />}</td>
                <td className="number">{t.spans}</td>
                <td className="number">{duration(t.ms)}</td>
              </tr>
            ))}
          </Table>
          <Note>
            {more && `Made of the newest ${spans.length} spans; there are more. `}
            Spans and time count only what matches the filters. Open a trace to see all of it.
          </Note>
        </>
      )}
    </Show>
  )
}
