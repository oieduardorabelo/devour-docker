import { createContext, useContext, useEffect, useState } from 'react'
import { type Answers, type Endpoint, type Params, type Result, read } from './api'

/** Changes when there may be new data. */
export const Revision = createContext('')

/** Reads again when the revision changes, and shows the old answer until the new one is there. */
export function useApi<E extends Endpoint>(endpoint: E, params: Params = {}): Result<Answers[E]> {
  const revision = useContext(Revision)
  const query = JSON.stringify([endpoint, params])
  const [last, setLast] = useState<{ query: string; result: Result<Answers[E]> }>()
  useEffect(() => {
    const control = new AbortController()
    read(endpoint, params, control.signal).then(
      (result) => setLast({ query, result }),
      () => {}, // aborted
    )
    return () => control.abort()
    // `query` stands for endpoint and params.
  }, [query, revision])
  return last?.query === query ? last.result : { state: 'loading' }
}
