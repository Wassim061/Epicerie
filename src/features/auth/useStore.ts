import { useCallback, useEffect, useState } from 'react'
import { readCache, writeCache } from '../../lib/localCache'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'

export interface Store {
  id: string
  name: string
  currency: string
}

type StoreState =
  | { status: 'loading' | 'none' | 'offline' | 'error' }
  | { status: 'ready'; store: Store }

export function useStore(userId: string) {
  const online = useOnlineStatus()
  const key = `epicerie-store:${userId}`
  const [state, setState] = useState<StoreState>(() => {
    const cached = readCache<Store>(key)
    return cached ? { status: 'ready', store: cached } : { status: 'loading' }
  })
  const [attempt, setAttempt] = useState(0)

  const save = useCallback(
    (store: Store) => {
      writeCache(key, store)
      setState({ status: 'ready', store })
    },
    [key],
  )

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!supabase) return
      if (!online) {
        setState((s) => (s.status === 'ready' ? s : { status: 'offline' }))
        return
      }
      setState((s) => (s.status === 'ready' ? s : { status: 'loading' }))
      // La règle RLS ne renvoie que le magasin de l'utilisateur connecté.
      const { data, error } = await supabase.from('stores').select('id, name, currency').maybeSingle()
      if (cancelled) return
      if (error) setState((s) => (s.status === 'ready' ? s : { status: 'error' }))
      else if (data) save(data as Store)
      else {
        writeCache(key, null)
        setState({ status: 'none' })
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [online, attempt, key, save])

  return { state, save, retry: () => setAttempt((n) => n + 1) }
}
