import { describe, expect, it } from 'vitest'
import type { Span } from './api'
import { groupTraces, levelOf, msBetween, sumEvery, timeline } from './model'
import { parseRoute, viewLink } from './route'

const T0 = 1798370282934567000n
const span = (span_id: string, parent_id: string, from: number, to: number, more: Partial<Span> = {}): Span => ({
  span_id, parent_id, start_ns: String(T0 + BigInt(from * 1e6)), end_ns: String(T0 + BigInt(to * 1e6)),
  name: span_id, status: 0, status_message: '', service: 'shop', trace_id: 't1', attributes: [], ...more,
})

describe('timeline', () => {
  it('puts parents before children, in order of start', () => {
    const { rows, totalMs } = timeline([span('late', 'root', 50, 90), span('deep', 'early', 12, 15), span('early', 'root', 10, 40), span('root', '', 0, 100)])
    expect(rows.map((r) => [r.span.span_id, r.depth])).toEqual([['root', 0], ['early', 1], ['deep', 2], ['late', 1]])
    expect(totalMs).toBe(100)
    expect(rows[3]).toMatchObject({ offsetMs: 50, ms: 40 })
  })
  it('shows spans whose parent is missing', () => {
    expect(timeline([span('a', 'gone', 0, 1)]).rows).toMatchObject([{ depth: 0 }])
  })
  it('shows every span once when parents form a circle', () => {
    expect(timeline([span('a', 'b', 0, 1), span('b', 'a', 1, 2), span('c', 'c', 2, 3)]).rows).toHaveLength(3)
  })
  it('takes an empty list', () => expect(timeline([])).toEqual({ rows: [], totalMs: 0 }))
})

it('keeps nanoseconds that a number cannot hold', () => {
  expect(msBetween('1798370282934567001', '1798370282934567002')).toBe(0.000001)
})

it('groups spans into traces, newest first', () => {
  const traces = groupTraces([span('a', '', 0, 10), span('b', 'a', 2, 30, { service: 'pay', status: 2 }), span('c', '', 5, 6, { trace_id: 't2' })])
  expect(traces.map((t) => t.id)).toEqual(['t2', 't1'])
  expect(traces[1]).toMatchObject({ ms: 30, spans: 2, failed: 1, services: ['shop', 'pay'] })
})

it('sums neighbours', () => expect(sumEvery([1, 2, 3, 4, 5], 2)).toEqual([3, 7, 5]))

describe('route', () => {
  it('keeps only the filters of the view, and has a default time', () => {
    expect(parseRoute('#/errors?service=a%20b&contains=x')).toEqual({ page: 'view', view: 'errors', filters: { since: '1h', service: 'a b' } })
  })
  it('goes to services from anything unknown', () => {
    for (const hash of ['', '#/constructor', '#/trace/nope']) expect(parseRoute(hash)).toMatchObject({ view: 'services' })
  })
  it('reads its own links', () => {
    expect(parseRoute(viewLink('logs', { since: '6h', contains: 'a&b=c?', env: '' }))).toEqual({ page: 'view', view: 'logs', filters: { since: '6h', contains: 'a&b=c?' } })
  })
})

it('names the levels of OpenTelemetry', () => {
  expect([0, 1, 4, 5, 9, 13, 17, 20, 21, 24, 25].map(levelOf)).toEqual([undefined, 'trace', 'trace', 'debug', 'info', 'warn', 'error', 'error', 'fatal', 'fatal', undefined])
})
