import { type ComponentType, useEffect, useState, useSyncExternalStore } from 'react'
import { type Params, read } from './api'
import { Filters } from './Filters'
import { VIEWS, type View, parseRoute, viewLink } from './route'
import { Revision } from './useApi'
import { Errors } from './views/Errors'
import { Logs } from './views/Logs'
import { Services } from './views/Services'
import { TracePage } from './views/TracePage'
import { Traces } from './views/Traces'
import { Uptime } from './views/Uptime'

const SCREENS: Record<View, ComponentType<{ filters: Params }>> = { services: Services, logs: Logs, traces: Traces, errors: Errors, uptime: Uptime }

type Updates = 'live' | 'paused'
const NEXT: Record<Updates, { to: Updates; label: string }> = {
  live: { to: 'paused', label: 'Pause' },
  paused: { to: 'live', label: 'Go live' },
}

// /api/events could tell sooner, but each open tab would hold one of the 4 threads of the API.
const LOOK_MS = 5_000
/** Checks and the time range move on, also when nothing new is stored. */
const ANYWAY_MS = 15_000

function useRevision(updates: Updates): string {
  const [revision, setRevision] = useState('')
  useEffect(() => {
    if (updates === 'paused') return
    const control = new AbortController()
    const look = async () => {
      if (document.hidden) return
      const now = await read('state', {}, control.signal).catch(() => undefined)
      const newest = now?.state === 'ready' ? now.data.newest : ''
      if (now) setRevision(`${newest} ${Math.floor(Date.now() / ANYWAY_MS)}`)
    }
    const timer = setInterval(look, LOOK_MS)
    document.addEventListener('visibilitychange', look)
    return () => {
      control.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [updates])
  return revision
}

const onHash = (changed: () => void) => {
  addEventListener('hashchange', changed)
  return () => removeEventListener('hashchange', changed)
}

export function App() {
  const route = parseRoute(useSyncExternalStore(onHash, () => location.hash))
  const [updates, setUpdates] = useState<Updates>('live')
  const current = route.page === 'view' ? route.view : 'traces'
  const Screen = SCREENS[current]
  return (
    <Revision value={useRevision(updates)}>
      <header>
        <strong>Devour</strong>
        <nav>
          {(Object.keys(VIEWS) as View[]).map((v) => (
            <a key={v} href={viewLink(v)} aria-current={v === current ? 'page' : undefined}>{VIEWS[v].label}</a>
          ))}
        </nav>
        <button onClick={() => setUpdates(NEXT[updates].to)}>{NEXT[updates].label}</button>
      </header>
      <main>
        {route.page === 'trace' ? (
          <TracePage key={route.trace} trace={route.trace} chosen={route.span} />
        ) : (
          <>
            <Filters view={route.view} filters={route.filters} />
            <Screen key={route.view} filters={route.filters} />
          </>
        )}
      </main>
    </Revision>
  )
}
