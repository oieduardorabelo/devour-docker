const two = (n: number) => String(n).padStart(2, '0')

export function time(ms: number | null): string {
  if (ms === null) return '–'
  const d = new Date(ms)
  const clock = `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
  const today = d.toDateString() === new Date().toDateString()
  return today ? clock : `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${clock}`
}
export function duration(ms: number | null): string {
  if (ms === null) return '–'
  if (ms === 0) return '0 ms'
  if (ms < 1) return `${(ms * 1000).toFixed(0)} µs`
  if (ms < 1000) return `${ms < 10 ? ms.toFixed(1) : ms.toFixed(0)} ms`
  if (ms < 60_000) return `${Number((ms / 1000).toFixed(2))} s`
  return `${(ms / 60_000).toFixed(1)} min`
}
export const count = (n: number) => n.toLocaleString('en')
export const percent = (part: number, all: number) => (all === 0 ? '–' : `${((part / all) * 100).toFixed(part ? 1 : 0)}%`)
export const rate = (perSecond: number) => (perSecond > 0 && perSecond < 0.01 ? '<0.01' : perSecond.toFixed(2))
export const plain = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value))
