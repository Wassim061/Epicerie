import { useState, type FormEvent } from 'react'
import { field } from '../../components/ui/kit'
import { supabase } from '../../lib/supabase'
import { authErrorMessage } from './errors'

export default function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    const res = await supabase!.auth.updateUser({ password })
    if (res.error) setMessage(authErrorMessage(res.error))
    else onDone()
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="mx-auto max-w-md space-y-3 p-6">
      <h1 className="text-xl font-bold">Nouveau mot de passe</h1>
      <input type="password" required minLength={8} autoComplete="new-password" aria-label="Nouveau mot de passe" placeholder="8 caractères minimum" className={field} value={password} onChange={(e) => setPassword(e.target.value)} />
      <button type="submit" className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white">Enregistrer</button>
      <p role="alert">{message}</p>
    </form>
  )
}
