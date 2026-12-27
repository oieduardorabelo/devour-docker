import type { Span } from './api'
import { plain } from './format'

const LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as const
export type Level = (typeof LEVELS)[number]
/** OpenTelemetry: four numbers for each level, from 1. */
export const levelOf = (severity: number): Level | undefined => (severity < 1 ? undefined : LEVELS[Math.floor((severity - 1) / 4)])

export const msOfNs = (ns: string) => Number(BigInt(ns) / 1_000_000n)
/** Exact for the difference, also where a number cannot hold the nanoseconds. */
export const msBetween = (from: string, to: string) => Number(BigInt(to) - BigInt(from)) / 1e6
export const failed = (span: Span) => span.status === 2

const earliest = (spans: Span[]) => spans.reduce((a, b) => (BigInt(b.start_ns) < BigInt(a.start_ns) ? b : a))
const latestEnd = (spans: Span[]) => spans.reduce((a, b) => (BigInt(b.end_ns) > BigInt(a) ? b.end_ns : a), '0')

/** `partial`: its root span was not found, so the trace began earlier and took longer. */
export type Trace = { id: string; first: Span; partial: boolean; services: { name: string; spans: number }[]; ms: number; spans: number; failed: number }

/** Traces, newest first, made of the spans that were found. That may not be all spans of a trace. */
export function groupTraces(spans: Span[]): Trace[] {
  const groups = Map.groupBy(spans, (s) => s.trace_id)
  return [...groups]
    .map(([id, all]) => {
      const root = all.find((s) => !s.parent_id)
      const first = root ?? earliest(all)
      return {
        id,
        first,
        partial: !root,
        services: [...Map.groupBy(all, (s) => s.service)].map(([name, own]) => ({ name, spans: own.length })),
        ms: msBetween(earliest(all).start_ns, latestEnd(all)),
        spans: all.length,
        failed: all.filter(failed).length,
      }
    })
    .sort((a, b) => (BigInt(b.first.start_ns) > BigInt(a.first.start_ns) ? 1 : -1))
}

export type Row = { span: Span; depth: number; children: number; offsetMs: number; ms: number; selfMs: number }
export type Timeline = { rows: Row[]; startNs: string; totalMs: number }

/** The time of a span in which none of its children ran. Children can overlap, or end after it. */
function selfTime(span: Span, children: Span[]): number {
  let [left, at] = [msBetween(span.start_ns, span.end_ns), 0]
  const end = left
  for (const child of children) {
    const from = Math.max(at, msBetween(span.start_ns, child.start_ns))
    const to = Math.min(end, msBetween(span.start_ns, child.end_ns))
    if (to > from) [left, at] = [left - (to - from), to]
  }
  return left
}

/** Parents before children, each group by start. Spans without a stored parent are at the top. */
export function timeline(spans: Span[]): Timeline {
  if (spans.length === 0) return { rows: [], startNs: '0', totalMs: 0 }
  const startNs = earliest(spans).start_ns
  const ids = new Set(spans.map((s) => s.span_id))
  const byStart = [...spans].sort((a, b) => msBetween(b.start_ns, a.start_ns))
  const children = Map.groupBy(byStart, (s) => (ids.has(s.parent_id) ? s.parent_id : ''))
  const rows: Row[] = []
  const seen = new Set<Span>()
  const add = (top: Span) => {
    // Not recursive: a trace can be very deep.
    const stack = [{ span: top, depth: 0 }]
    for (let next = stack.pop(); next; next = stack.pop()) {
      const { span, depth } = next
      if (seen.has(span)) continue
      seen.add(span)
      const below = children.get(span.span_id) ?? []
      rows.push({ span, depth, children: below.length, offsetMs: msBetween(startNs, span.start_ns), ms: msBetween(span.start_ns, span.end_ns), selfMs: selfTime(span, below) })
      for (const child of below.toReversed()) stack.push({ span: child, depth: depth + 1 })
    }
  }
  children.get('')?.forEach(add)
  byStart.forEach(add) // Damaged data: spans that are each other's parent.
  return { rows, startNs, totalMs: msBetween(startNs, latestEnd(spans)) }
}

export type VisibleRow = Row & { hidden: number; hiddenFailed: number }

/** Leaves out what is below a folded span, and counts it there. */
export function unfolded(rows: Row[], folded: ReadonlySet<string>): VisibleRow[] {
  const out: VisibleRow[] = []
  let inside: VisibleRow | undefined
  for (const row of rows) {
    if (inside && row.depth > inside.depth) {
      inside.hidden += 1
      if (failed(row.span)) inside.hiddenFailed += 1
      continue
    }
    const shown = { ...row, hidden: 0, hiddenFailed: 0 }
    out.push(shown)
    inside = folded.has(row.span.span_id) ? shown : undefined
  }
  return out
}

export function matches(span: Span, text: string): boolean {
  const want = text.toLowerCase()
  const values = [span.name, span.service, span.status_message, ...span.attributes.map((a) => `${a.key}=${plain(a.value)}`)]
  return values.some((v) => v.toLowerCase().includes(want))
}

export type Range = { from: number; to: number }

/** Round numbers inside the range, about `want` of them. */
export function ticks({ from, to }: Range, want: number): number[] {
  const rough = (to - from) / want
  if (!(rough > 0)) return [from]
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = ([1, 2, 5].find((n) => n * power >= rough) ?? 10) * power
  const out: number[] = []
  for (let i = Math.ceil(from / step); i * step <= to; i++) out.push(i * step)
  return out
}

/** Whole powers of ten around the values, for an axis where each step is ten times more. */
export function decades(values: number[]): Range {
  const some = values.filter((v) => v > 0)
  if (some.length === 0) return { from: 0, to: 1 }
  const from = Math.floor(Math.log10(Math.min(...some)))
  return { from, to: Math.max(from + 1, Math.ceil(Math.log10(Math.max(...some)))) }
}

/** Fewer, wider columns: sums of `size` neighbours. */
export function sumEvery(values: number[], size: number): number[] {
  const out: number[] = []
  values.forEach((v, i) => (out[Math.floor(i / size)] = (out[Math.floor(i / size)] ?? 0) + v))
  return out
}
