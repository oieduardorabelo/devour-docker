import type { ReactNode } from 'react'
import { type AlertState, type Attribute, type CheckState, type ErrorState, type Result, saveKey } from './api'
import { plain } from './format'
import type { Level } from './model'

type Tone = 'good' | 'warning' | 'serious' | 'critical' | 'neutral'
type Failure = 'failed'

const BADGES: Record<Level | ErrorState | CheckState | AlertState | Failure, { tone: Tone; icon: string }> = {
  trace: { tone: 'neutral', icon: '·' },
  debug: { tone: 'neutral', icon: '·' },
  info: { tone: 'neutral', icon: 'i' },
  warn: { tone: 'warning', icon: '!' },
  error: { tone: 'critical', icon: '✕' },
  fatal: { tone: 'critical', icon: '✕' },
  new: { tone: 'critical', icon: '✕' },
  back: { tone: 'critical', icon: '↺' },
  open: { tone: 'serious', icon: '!' },
  resolved: { tone: 'good', icon: '✓' },
  ignored: { tone: 'neutral', icon: '·' },
  up: { tone: 'good', icon: '✓' },
  ok: { tone: 'good', icon: '✓' },
  failing: { tone: 'warning', icon: '!' },
  pending: { tone: 'warning', icon: '!' },
  down: { tone: 'critical', icon: '✕' },
  firing: { tone: 'critical', icon: '✕' },
  unknown: { tone: 'neutral', icon: '?' },
  failed: { tone: 'critical', icon: '✕' },
}
export function Badge({ of }: { of: keyof typeof BADGES }) {
  const { tone, icon } = BADGES[of]
  return (
    <span className="badge">
      <span className={`dot ${tone}`} aria-hidden>
        {icon}
      </span>
      {of}
    </span>
  )
}

export const Note = ({ children }: { children: ReactNode }) => <p className="note">{children}</p>

function Unlock() {
  return (
    <form
      className="unlock"
      onSubmit={(e) => {
        e.preventDefault()
        saveKey(String(new FormData(e.currentTarget).get('key')).trim())
        location.reload()
      }}
    >
      <h2>API key</h2>
      <p>This server needs its API key: the key, not the hash. It stays in this browser tab only.</p>
      <input name="key" type="password" required autoFocus autoComplete="off" aria-label="API key" />
      <button>Open</button>
    </form>
  )
}

export function Show<T>({ result, children }: { result: Result<T>; children: (data: T) => ReactNode }) {
  switch (result.state) {
    case 'loading':
      return <Note>Loading…</Note>
    case 'locked':
      return <Unlock />
    case 'failed':
      return <p className="note" role="alert">{result.message}</p>
    case 'ready':
      return children(result.data)
  }
}

export function Table({ head, children, empty }: { head: (string | { number: string })[]; children: ReactNode[]; empty: string }) {
  if (children.length === 0) return <Note>{empty}</Note>
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>{head.map((h) => (typeof h === 'string' ? <th key={h}>{h}</th> : <th key={h.number} className="number">{h.number}</th>))}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function Attributes({ of }: { of: Attribute[] }) {
  if (of.length === 0) return <Note>No attributes</Note>
  return (
    <dl>
      {of.map((a, i) => (
        <div key={i}>
          <dt>{a.key}</dt>
          <dd>{plain(a.value)}</dd>
        </div>
      ))}
    </dl>
  )
}
