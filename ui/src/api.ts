/** Answers of the read API of Devour 0.1.2. Only the fields that the UI shows. */
export type Attribute = { key: string; value: unknown }

export type Service = {
  service: string
  version: string
  environments: string[]
  requests: number
  failed: number
  requests_per_second: number
  p50_ms_at_most: number | null
  p95_ms_at_most: number | null
  p99_ms_at_most: number | null
  error_logs: number
  requests_by_slot: number[]
  failed_by_slot: number[]
}
export type Log = {
  time_ns: string
  severity: number
  service: string
  environment: string
  body: unknown
  trace_id: string
  span_id: string
  attributes: Attribute[]
}
export type Span = {
  start_ns: string
  end_ns: string
  name: string
  kind: number
  status: number
  status_message: string
  service: string
  trace_id: string
  span_id: string
  parent_id: string
  attributes: Attribute[]
}
/** What the trace waited for: these times add up to the time of the root span. */
export type CriticalStep = { span_id: string; service: string; name: string; self_ns: string; share: string }
export type ErrorState = 'new' | 'open' | 'back' | 'resolved' | 'ignored'
export type ErrorGroup = {
  id: string
  state: ErrorState
  service: string
  environment: string
  source: string
  kind: string
  message: string
  last_trace_id: string
  count: number
  first_ms: number
  last_ms: number
}
export type CheckState = 'up' | 'failing' | 'down' | 'unknown'
export type AlertState = 'ok' | 'pending' | 'firing' | 'unknown'
type Tally = { up: number; failed: number }
export type Check = {
  check: string
  state: CheckState
  reason: string
  last_check_ms: number | null
  answer_ms: number | null
  last_24_hours: Tally
  last_30_days: Tally
}
export type Alert = { alert: string; state: AlertState; reason: string; last_look_ms: number | null }
export type Incident = ({ check: string } | { alert: string }) & { reason: string; since_ms: number; until_ms: number | null }

export type Answers = {
  services: { since_ms: number; slot_ms: number; services: Service[] }
  logs: { logs: Log[]; more: boolean }
  spans: { spans: Span[]; more: boolean; critical_path?: CriticalStep[] }
  errors: { groups: ErrorGroup[]; more: boolean }
  uptime: { checks: Check[]; alerts: Alert[]; incidents: Incident[] }
  state: { newest: string }
}
export type Endpoint = keyof Answers
export type Params = Record<string, string>

export type Result<T> =
  | { state: 'loading' }
  | { state: 'ready'; data: T }
  | { state: 'locked' }
  | { state: 'failed'; message: string }

// Only for this tab, and gone when it closes.
const KEY = 'devour-api-key'
export const saveKey = (key: string) => sessionStorage.setItem(KEY, key)

export async function read<E extends Endpoint>(endpoint: E, params: Params, signal: AbortSignal): Promise<Result<Answers[E]>> {
  const key = sessionStorage.getItem(KEY)
  const query = new URLSearchParams(params).toString()
  try {
    const answer = await fetch(`/api/${endpoint}${query && `?${query}`}`, {
      signal,
      headers: key ? { authorization: `Bearer ${key}` } : {},
    })
    if (answer.status === 401) return { state: 'locked' }
    const body = await answer.json().catch(() => null)
    if (answer.ok && body) return { state: 'ready', data: body }
    return { state: 'failed', message: body?.error ?? `Devour does not answer (HTTP ${answer.status})` }
  } catch (e) {
    if (signal.aborted) throw e
    return { state: 'failed', message: 'No connection to the server' }
  }
}
