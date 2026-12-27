import { useEffect, useState } from 'react'
import { readCache, writeCache } from '../../lib/localCache'
import { AUTH_STORAGE_KEY, supabase } from '../../lib/supabase'

export interface Identity {
  userId: string
  email: string
}

const KEY = 'epicerie-identity'

function initialIdentity(): Identity | null {
  // La session doit encore exister ; elle peut être expirée si l'on est hors ligne.
  return readCache(AUTH_STORAGE_KEY) ? readCache<Identity>(KEY) : null
}

export function useAuth() {
  const [identity, setIdentity] = useState<Identity | null>(initialIdentity)

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        const next = { userId: session.user.id, email: session.user.email ?? '' }
        writeCache(KEY, next)
        setIdentity((old) => (old?.userId === next.userId && old.email === next.email ? old : next))
      } else if (event === 'SIGNED_OUT' || !readCache(AUTH_STORAGE_KEY)) {
        // Une simple coupure réseau ne déconnecte pas l'utilisateur.
        writeCache(KEY, null)
        setIdentity(null)
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return identity
}
