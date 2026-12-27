import type { Span } from './api'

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

export type Trace = { id: string; first: Span; services: string[]; ms: number; spans: number; failed: number }

/** Traces, newest first, made of the spans that were found. That may not be all spans of a trace. */
export function groupTraces(spans: Span[]): Trace[] {
  const groups = Map.groupBy(spans, (s) => s.trace_id)
  return [...groups]
    .map(([id, all]) => {
      const first = all.find((s) => !s.parent_id) ?? earliest(all)
      return {
        id,
        first,
        services: [...new Set(all.map((s) => s.service))],
        ms: msBetween(earliest(all).start_ns, latestEnd(all)),
        spans: all.length,
        failed: all.filter(failed).length,
      }
    })
    .sort((a, b) => (BigInt(b.first.start_ns) > BigInt(a.first.start_ns) ? 1 : -1))
}

export type Row = { span: Span; depth: number; offsetMs: number; ms: number }

/** Parents before children, each group by start. Spans without a stored parent are at the top. */
export function timeline(spans: Span[]): { rows: Row[]; totalMs: number } {
  if (spans.length === 0) return { rows: [], totalMs: 0 }
  const start = earliest(spans).start_ns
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
      rows.push({ span, depth, offsetMs: msBetween(start, span.start_ns), ms: msBetween(span.start_ns, span.end_ns) })
      for (const child of (children.get(span.span_id) ?? []).toReversed()) stack.push({ span: child, depth: depth + 1 })
    }
  }
  children.get('')?.forEach(add)
  byStart.forEach(add) // Damaged data: spans that are each other's parent.
  return { rows, totalMs: msBetween(start, latestEnd(spans)) }
}

/** Fewer, wider columns: sums of `size` neighbours. */
export function sumEvery(values: number[], size: number): number[] {
  const out: number[] = []
  values.forEach((v, i) => (out[Math.floor(i / size)] = (out[Math.floor(i / size)] ?? 0) + v))
  return out
}
