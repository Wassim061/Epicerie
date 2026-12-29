import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'

/** Affiche ou non l'administration. Le serveur vérifie de nouveau chaque action. */
export function useIsAdmin(userId: string): boolean {
  const online = useOnlineStatus()
  const [admin, setAdmin] = useState(false)
  useEffect(() => {
    if (!online) return
    void supabase.rpc('has_role', { _user_id: userId, _role: 'admin' }).then(({ data }) => setAdmin(data === true))
  }, [online, userId])
  return admin && online
}
