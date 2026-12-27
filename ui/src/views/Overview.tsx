import { type PointerEvent, useState } from 'react'
import { colorOf } from '../colors'
import { duration } from '../format'
import { type Range, type Row, failed, ticks } from '../model'

const LEAST = 0.005 // Less than this part of the width is a click, not a choice.

/** The whole trace, small. Drag over it to see only that time below. */
export function Overview({ rows, totalMs, range, onRange }: { rows: Row[]; totalMs: number; range: Range; onRange: (range: Range | undefined) => void }) {
  const [drag, setDrag] = useState<{ start: number; now: number }>()
  const at = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    return Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
  }
  const part = (ms: number) => `${(ms / totalMs) * 100}%`
  const chosen = drag ? { from: Math.min(drag.start, drag.now) * totalMs, to: Math.max(drag.start, drag.now) * totalMs } : range
  return (
    <div
      className="overview"
      title="Drag to zoom, double-click to see all"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setDrag({ start: at(e), now: at(e) })
      }}
      onPointerMove={(e) => drag && setDrag({ ...drag, now: at(e) })}
      onPointerUp={() => {
        if (drag && Math.abs(drag.now - drag.start) > LEAST) onRange(chosen)
        setDrag(undefined)
      }}
      onPointerCancel={() => setDrag(undefined)}
      onDoubleClick={() => onRange(undefined)}
    >
      {ticks({ from: 0, to: totalMs }, 5).map((ms) => (
        <span key={ms} className="tick" style={{ left: part(ms) }}>{duration(ms)}</span>
      ))}
      <div className="lines">
        {rows.map(({ span, offsetMs, ms }, i) => (
          <i key={span.span_id} style={{ left: part(offsetMs), width: part(ms), top: `${(i / rows.length) * 100}%`, background: failed(span) ? 'var(--critical)' : colorOf(span.service) }} />
        ))}
      </div>
      <div className="outside" style={{ left: 0, width: part(chosen.from) }} />
      <div className="outside" style={{ right: 0, width: part(totalMs - chosen.to) }} />
    </div>
  )
}
