import type { Params } from './api'

export const SINCE = ['15m', '1h', '6h', '24h', '7d'] as const
export const SEVERITIES = ['debug', 'info', 'warn', 'error', 'fatal'] as const

/** The names are the parameters of the API. */
export type Filter = 'since' | 'service' | 'env' | 'severity' | 'contains' | 'errors' | 'slower_than_ms' | 'all'
export type View = 'services' | 'logs' | 'traces' | 'errors' | 'uptime'

export const VIEWS: Record<View, { label: string; filters: Filter[] }> = {
  services: { label: 'Services', filters: ['since', 'service', 'env'] },
  logs: { label: 'Logs', filters: ['since', 'service', 'env', 'severity', 'contains'] },
  traces: { label: 'Traces', filters: ['since', 'service', 'env', 'errors', 'slower_than_ms', 'contains'] },
  errors: { label: 'Errors', filters: ['since', 'service', 'env', 'all'] },
  uptime: { label: 'Uptime', filters: [] },
}

export type Route = { page: 'view'; view: View; filters: Params } | { page: 'trace'; trace: string }

const isView = (text: string): text is View => Object.hasOwn(VIEWS, text)

/** `#/logs?service=shop` or `#/trace/<id>` */
export function parseRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?')
  const trace = /^trace\/([0-9a-f]{32})$/.exec(path)?.[1]
  if (trace) return { page: 'trace', trace }
  const view = isView(path) ? path : 'services'
  const given = new URLSearchParams(query)
  const filters: Params = {}
  for (const name of VIEWS[view].filters) {
    const value = given.get(name) || (name === 'since' ? '1h' : '')
    if (value) filters[name] = value
  }
  return { page: 'view', view, filters }
}

export function viewLink(view: View, filters: Params = {}): string {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString()
  return `#/${view}${query && `?${query}`}`
}
export const traceLink = (trace: string) => `#/trace/${trace}`
