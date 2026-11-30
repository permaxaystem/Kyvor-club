import { useCallback, useEffect, useRef, useState } from 'react'

/** Carrega dados assíncronos com estado de loading/erro e função de recarga. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)
  const seq = useRef(0)
  // Hook genérico: as dependências são repassadas pelo chamador.
  // oxlint-disable-next-line react/use-memo, react-hooks/exhaustive-deps
  const run = useCallback(fn, deps)

  const reload = useCallback(async () => {
    const id = ++seq.current
    setLoading(true)
    try {
      const result = await run()
      if (id === seq.current) {
        setData(result)
        setError(null)
      }
    } catch (err) {
      if (id === seq.current) setError(err)
    } finally {
      if (id === seq.current) setLoading(false)
    }
  }, [run])

  useEffect(() => {
    // Sincroniza com uma fonte externa (Supabase); o loading é intencional.
    // oxlint-disable-next-line react/set-state-in-effect
    void reload()
  }, [reload])

  return { data, error, loading, reload, setData }
}
