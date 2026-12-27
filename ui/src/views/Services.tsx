import { useState } from 'react'
import type { Params, Service } from '../api'
import { count, duration, percent, rate, time } from '../format'
import { sumEvery } from '../model'
import { Show, Table } from '../parts'
import { viewLink } from '../route'
import { useApi } from '../useApi'

const TOGETHER = 2 // slots in one column
const HEIGHT = 32

function Requests({ of, since, slot }: { of: Service; since: number; slot: number }) {
  const [at, setAt] = useState<number>()
  const all = sumEvery(of.requests_by_slot, TOGETHER)
  const bad = sumEvery(of.failed_by_slot, TOGETHER)
  const most = Math.max(1, ...all)
  const size = (n: number) => (n === 0 ? 0 : Math.max(2, (n / most) * HEIGHT))
  return (
    <div className="columns" onMouseLeave={() => setAt(undefined)}>
      {all.map((n, i) => (
        <div key={i} className="column" onMouseEnter={() => setAt(i)}>
          <i className="ok" style={{ height: size(n - (bad[i] ?? 0)) }} />
          <i className="bad" style={{ height: size(bad[i] ?? 0) }} />
        </div>
      ))}
      {at !== undefined && (
        <div className="tip">
          <b>{time(since + at * slot * TOGETHER)}</b> {count(all[at] ?? 0)} requests, {count(bad[at] ?? 0)} failed
        </div>
      )}
    </div>
  )
}

export function Services({ filters }: { filters: Params }) {
  return (
    <Show result={useApi('services', filters)}>
      {(data) => (
        <>
          <p className="legend">
            <i className="ok" /> succeeded <i className="bad" /> failed
          </p>
          <Table
            empty="No services sent data in this time."
            head={['Service', 'Version', 'Environment', 'Requests over time', { number: 'Requests' }, { number: 'Per second' }, { number: 'Failed' }, { number: 'p50 ≤' }, { number: 'p95 ≤' }, { number: 'p99 ≤' }, { number: 'Error logs' }]}
          >
            {data.services.map((s) => {
              const same = { service: s.service, since: filters.since ?? '' }
              return (
                <tr key={s.service}>
                  <td><a href={viewLink('traces', same)}>{s.service || '(no name)'}</a></td>
                  <td>{s.version}</td>
                  <td>{s.environments.join(', ')}</td>
                  <td><Requests of={s} since={data.since_ms} slot={data.slot_ms} /></td>
                  <td className="number">{count(s.requests)}</td>
                  <td className="number">{rate(s.requests_per_second)}</td>
                  <td className="number"><a href={viewLink('traces', { ...same, errors: 'yes' })}>{percent(s.failed, s.requests)}</a></td>
                  <td className="number">{duration(s.p50_ms_at_most)}</td>
                  <td className="number">{duration(s.p95_ms_at_most)}</td>
                  <td className="number">{duration(s.p99_ms_at_most)}</td>
                  <td className="number"><a href={viewLink('logs', { ...same, severity: 'error' })}>{count(s.error_logs)}</a></td>
                </tr>
              )
            })}
          </Table>
        </>
      )}
    </Show>
  )
}
