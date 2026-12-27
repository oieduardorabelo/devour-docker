/** The colours of services, see --service-N in style.css. No red: that is for failures. */
const COLORS = 7
const seen = new Map<string, string>()

/** A service keeps its colour while the page is open. The name is always beside it, so later ones can share grey. */
export function colorOf(service: string): string {
  let color = seen.get(service)
  if (!color) {
    color = seen.size < COLORS ? `var(--service-${seen.size + 1})` : 'var(--service-other)'
    seen.set(service, color)
  }
  return color
}
