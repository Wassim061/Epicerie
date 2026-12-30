import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'

/** Affiche ou non l'administration. Le serveur vérifie de nouveau chaque action. */
export function useIsAdmin(userId: string): boolean {
  const online = useOnlineStatus()
  const [admin, setAdmin] = useState(false)
  useEffect(() => {
    if (!online) return
    // Cette fonction SQL (004 et 011) refuse tout compte qui n'est pas administrateur.
    void supabase.rpc('admin_list_accounts').then(({ error }) => setAdmin(!error))
  }, [online, userId])
  return admin && online
}
