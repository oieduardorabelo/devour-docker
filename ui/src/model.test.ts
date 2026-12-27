import { describe, expect, it } from 'vitest'
import type { Span } from './api'
import { decades, groupTraces, levelOf, matches, msBetween, sumEvery, ticks, timeline, unfolded } from './model'
import { parseRoute, traceLink, viewLink } from './route'

const T0 = 1798370282934567000n
const span = (span_id: string, parent_id: string, from: number, to: number, more: Partial<Span> = {}): Span => ({
  span_id, parent_id, start_ns: String(T0 + BigInt(from * 1e6)), end_ns: String(T0 + BigInt(to * 1e6)),
  name: span_id, kind: 1, status: 0, status_message: '', service: 'shop', trace_id: 't1', attributes: [], ...more,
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
  it('takes an empty list', () => expect(timeline([])).toMatchObject({ rows: [], totalMs: 0 }))
  it('knows the time of a span without its children, that overlap and end late', () => {
    const { rows } = timeline([span('root', '', 0, 100), span('a', 'root', 10, 40), span('b', 'root', 30, 50), span('c', 'root', 90, 130)])
    expect(rows.map((r) => r.selfMs)).toEqual([50, 30, 20, 40])
  })
})

it('keeps nanoseconds that a number cannot hold', () => {
  expect(msBetween('1798370282934567001', '1798370282934567002')).toBe(0.000001)
})

it('groups spans into traces, newest first', () => {
  const traces = groupTraces([span('a', '', 0, 10), span('b', 'a', 2, 30, { service: 'pay', status: 2 }), span('c', '', 5, 6, { trace_id: 't2' })])
  expect(traces.map((t) => t.id)).toEqual(['t2', 't1'])
  expect(groupTraces([span('b', 'a', 2, 30)])).toMatchObject([{ partial: true }])
  expect(traces[1]).toMatchObject({ partial: false, ms: 30, spans: 2, failed: 1, services: [{ name: 'shop', spans: 1 }, { name: 'pay', spans: 1 }] })
})

it('sums neighbours', () => expect(sumEvery([1, 2, 3, 4, 5], 2)).toEqual([3, 7, 5]))

describe('route', () => {
  it('keeps the chosen span of a trace', () => {
    const id = 'a'.repeat(32)
    expect(parseRoute(traceLink(id, 'b1'))).toEqual({ page: 'trace', trace: id, span: 'b1' })
    expect(parseRoute(traceLink(id))).toMatchObject({ span: '' })
  })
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

describe('folding', () => {
  const { rows } = timeline([span('root', '', 0, 100), span('a', 'root', 10, 40), span('deep', 'a', 12, 15, { status: 2 }), span('b', 'root', 50, 60)])
  it('hides and counts what is below', () => {
    expect(unfolded(rows, new Set(['a'])).map((r) => [r.span.span_id, r.hidden, r.hiddenFailed])).toEqual([['root', 0, 0], ['a', 1, 1], ['b', 0, 0]])
    expect(unfolded(rows, new Set(['root', 'a']))).toMatchObject([{ hidden: 3, hiddenFailed: 1 }])
  })
  it('shows all when nothing is folded', () => expect(unfolded(rows, new Set())).toHaveLength(4))
})

it('finds spans by name, service and attribute', () => {
  const s = span('GET /x', '', 0, 1, { attributes: [{ key: 'db.system', value: 'PostgreSQL' }] })
  expect(['get', 'SHOP', 'system=postgres', 'other'].map((t) => matches(s, t))).toEqual([true, true, true, false])
})

it('puts ticks at round numbers', () => {
  expect(ticks({ from: 0, to: 300 }, 5)).toEqual([0, 100, 200, 300])
  expect(ticks({ from: 33, to: 71 }, 4)).toEqual([40, 50, 60, 70])
  expect(ticks({ from: 5, to: 5 }, 4)).toEqual([5])
})

it('has at least one power of ten on the axis', () => {
  expect(decades([60, 300])).toEqual({ from: 1, to: 3 })
  expect(decades([100])).toEqual({ from: 2, to: 3 })
  expect(decades([0])).toEqual({ from: 0, to: 1 })
})
