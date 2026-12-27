import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { authErrorMessage } from '../auth/errors'

const box = 'w-full rounded-xl border border-slate-300 px-3 py-3 text-base'

export default function PasswordPanel({ email }: { email: string }) {
  const online = useOnlineStatus()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    if (next !== confirm) return setMessage('Les deux nouveaux mots de passe sont différents.')
    setBusy(true)
    setMessage('')
    // On vérifie d'abord l'ancien mot de passe.
    let { error } = await supabase.auth.signInWithPassword({ email, password: current })
    if (!error) ({ error } = await supabase.auth.updateUser({ password: next }))
    setBusy(false)
    if (error) return setMessage(authErrorMessage(error))
    setCurrent(''); setNext(''); setConfirm('')
    setMessage('Mot de passe modifié.')
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Modifier le mot de passe</h2>
      <input type="password" required autoComplete="current-password" placeholder="Mot de passe actuel" className={box} value={current} onChange={(e) => setCurrent(e.target.value)} />
      <input type="password" required minLength={8} autoComplete="new-password" placeholder="Nouveau (8 caractères minimum)" className={box} value={next} onChange={(e) => setNext(e.target.value)} />
      <input type="password" required minLength={8} autoComplete="new-password" placeholder="Confirmer le nouveau" className={box} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {message && <p role="status" className="text-sm">{message}</p>}
      <button type="submit" disabled={busy || !online} className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white disabled:opacity-50">Modifier</button>
    </form>
  )
}
