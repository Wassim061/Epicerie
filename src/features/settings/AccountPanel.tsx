import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'

export default function AccountPanel({ email, pending = 0 }: { email: string; pending?: number }) {
  const online = useOnlineStatus()
  const [message, setMessage] = useState('')

  async function signOut() {
    if (!supabase) return
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) setMessage('Déconnexion impossible. Réessayez.')
  }

  return (
    <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Mon compte</h2>
      <p className="text-sm break-all text-slate-600">{email}</p>
      <button
        type="button"
        onClick={() => void signOut()}
        disabled={!online || pending > 0}
        className="w-full rounded-xl border border-red-300 py-3 font-semibold text-red-700 disabled:opacity-50"
      >
        Se déconnecter
      </button>
      {!online && <p className="text-sm text-slate-600">La déconnexion nécessite Internet.</p>}
      {pending > 0 && (
        <p className="text-sm text-slate-600">
          Déconnexion possible après la synchronisation ({pending} en attente).
        </p>
      )}
      {message && (
        <p role="alert" className="text-sm text-red-700">
          {message}
        </p>
      )}
    </section>
  )
}
