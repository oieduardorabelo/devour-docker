import type { Incident } from '../api'
import { duration, percent, time } from '../format'
import { Badge, Show, Table } from '../parts'
import { useApi } from '../useApi'

const share = ({ up, failed }: { up: number; failed: number }) => percent(up, up + failed)
const nameOf = (i: Incident) => ('check' in i ? i.check : i.alert)

export function Uptime() {
  return (
    <Show result={useApi('uptime')}>
      {({ checks, alerts, incidents }) => (
        <>
          <h2>Checks</h2>
          <Table empty="No checks. Add them in uptime.json." head={['State', 'Check', 'Reason', { number: '24 hours' }, { number: '30 days' }, { number: 'Answer' }, 'Last check']}>
            {checks.map((c) => (
              <tr key={c.check}>
                <td><Badge of={c.state} /></td>
                <td>{c.check}</td>
                <td className="wide">{c.reason}</td>
                <td className="number">{share(c.last_24_hours)}</td>
                <td className="number">{share(c.last_30_days)}</td>
                <td className="number">{duration(c.answer_ms)}</td>
                <td>{time(c.last_check_ms)}</td>
              </tr>
            ))}
          </Table>
          <h2>Alerts</h2>
          <Table empty="No alerts. Add them in uptime.json." head={['State', 'Alert', 'Reason', 'Last look']}>
            {alerts.map((a) => (
              <tr key={a.alert}>
                <td><Badge of={a.state} /></td>
                <td>{a.alert}</td>
                <td className="wide">{a.reason}</td>
                <td>{time(a.last_look_ms)}</td>
              </tr>
            ))}
          </Table>
          <h2>Incidents</h2>
          <Table empty="No incidents." head={['Check or alert', 'Reason', 'Began', 'Ended']}>
            {incidents.map((i) => (
              <tr key={`${nameOf(i)} ${i.since_ms}`}>
                <td>{nameOf(i)}</td>
                <td className="wide">{i.reason}</td>
                <td>{time(i.since_ms)}</td>
                <td>{i.until_ms === null ? 'not yet' : time(i.until_ms)}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </Show>
  )
}
