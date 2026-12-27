import type { ReactNode } from 'react'
import type { Params } from './api'
import { type Filter, SEVERITIES, SINCE, VIEWS, type View, viewLink } from './route'

type Control =
  | { kind: 'choice'; label: string; options: readonly string[]; none?: string }
  | { kind: 'text'; label: string; type: 'search' | 'number'; hint?: string }
  | { kind: 'switch'; label: string }

const CONTROLS: Record<Filter, Control> = {
  since: { kind: 'choice', label: 'Last', options: SINCE },
  service: { kind: 'text', label: 'Service', type: 'search' },
  env: { kind: 'text', label: 'Environment', type: 'search' },
  severity: { kind: 'choice', label: 'Level from', options: SEVERITIES, none: 'all' },
  contains: { kind: 'text', label: 'Text', type: 'search' },
  where: { kind: 'text', label: 'Attribute', type: 'search', hint: 'key=value' },
  errors: { kind: 'switch', label: 'Only failed' },
  slower_than_ms: { kind: 'text', label: 'Slower than (ms)', type: 'number' },
  all: { kind: 'switch', label: 'Also resolved and ignored' },
}

export function Filters({ view, filters }: { view: View; filters: Params }) {
  const set = (name: Filter, value: string) => {
    if (value !== (filters[name] ?? '')) location.hash = viewLink(view, { ...filters, [name]: value })
  }
  const input = (name: Filter): ReactNode => {
    const control = CONTROLS[name]
    const value = filters[name] ?? ''
    switch (control.kind) {
      case 'choice':
        return (
          <select value={value} onChange={(e) => set(name, e.target.value)}>
            {control.none && <option value="">{control.none}</option>}
            {control.options.map((o) => <option key={o}>{o}</option>)}
          </select>
        )
      case 'switch':
        return <input type="checkbox" checked={value === 'yes'} onChange={(e) => set(name, e.target.checked ? 'yes' : '')} />
      case 'text':
        return (
          <input
            key={value}
            type={control.type}
            min={control.type === 'number' ? 0 : undefined}
            defaultValue={value}
            placeholder={control.hint}
            onBlur={(e) => set(name, e.target.value.trim())}
            onKeyDown={(e) => e.key === 'Enter' && set(name, e.currentTarget.value.trim())}
          />
        )
    }
  }
  return (
    <div className="filters">
      {VIEWS[view].filters.map((name) => <label key={name}>{CONTROLS[name].label} {input(name)}</label>)}
    </div>
  )
}
