import { useEffect, useState } from 'react'
import { checkSupabase, supabaseConfigError } from '../lib/supabase'
import { useOnlineStatus } from '../lib/useOnlineStatus'

type State = 'checking' | 'ok' | 'error'

export default function SupabaseStatus() {
  const online = useOnlineStatus()
  const [state, setState] = useState<State>('checking')

  useEffect(() => {
    if (supabaseConfigError || !online) return
    const controller = new AbortController()
    setState('checking')
    checkSupabase(controller.signal)
      .then((ok) => setState(ok ? 'ok' : 'error'))
      .catch(() => {
        if (!controller.signal.aborted) setState('error')
      })
    return () => controller.abort()
  }, [online])

  let message: string
  if (supabaseConfigError) message = supabaseConfigError
  else if (!online) message = 'Hors ligne : le serveur sera vérifié au retour d’Internet.'
  else if (state === 'checking') message = 'Connexion au serveur…'
  else if (state === 'ok') message = 'Serveur Supabase connecté.'
  else message = 'Serveur injoignable ou clé incorrecte.'

  return (
    <p role="note" className="rounded-2xl bg-white p-4 text-sm shadow-sm">
      {message}
    </p>
  )
}
