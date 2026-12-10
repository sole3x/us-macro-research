import { useEffect, useState } from 'react'
import { fetchData } from './data'

export function useData<T>(path: string | null): { data: T | null; error: boolean } {
  const [state, setState] = useState<{ data: T | null; error: boolean }>({ data: null, error: false })
  useEffect(() => {
    if (!path) return
    let alive = true
    setState({ data: null, error: false })
    fetchData<T>(path).then((d) => alive && setState({ data: d, error: false }))
      .catch(() => alive && setState({ data: null, error: true }))
    return () => { alive = false }
  }, [path])
  return state
}
