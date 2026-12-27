import type { Params } from '../api'
import { count, time } from '../format'
import { Badge, Note, Show, Table } from '../parts'
import { traceLink } from '../route'
import { useApi } from '../useApi'

export function Errors({ filters }: { filters: Params }) {
  return (
    <Show result={useApi('errors', filters)}>
      {({ groups, more }) => (
        <>
          <Table empty="No errors in this time." head={['State', 'Error', 'Service', 'Environment', { number: 'Count' }, 'First', 'Last', '', 'Id']}>
            {groups.map((g) => (
              <tr key={g.id}>
                <td><Badge of={g.state} /></td>
                <td className="wide">{g.kind && <b>{g.kind} </b>}{g.message}</td>
                <td>{g.service}</td>
                <td>{g.environment}</td>
                <td className="number">{count(g.count)}</td>
                <td>{time(g.first_ms)}</td>
                <td>{time(g.last_ms)}</td>
                <td>{g.last_trace_id && <a href={traceLink(g.last_trace_id)}>Last trace</a>}</td>
                <td><code>{g.id}</code></td>
              </tr>
            ))}
          </Table>
          {more && <Note>There are more. Only {groups.length} are shown.</Note>}
          <Note>To mark one as fixed: <code>devour errors --resolve &lt;id&gt;</code></Note>
        </>
      )}
    </Show>
  )
}
