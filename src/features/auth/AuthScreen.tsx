import { useState, type FormEvent } from 'react'
import SupabaseStatus from '../../components/SupabaseStatus'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { authErrorMessage } from './errors'

export default function AuthScreen() {
  const online = useOnlineStatus()
  const [signUp, setSignUp] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true)
    setMessage('')
    const credentials = { email: email.trim(), password }
    const { data, error } = signUp
      ? await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: window.location.origin } })
      : await supabase.auth.signInWithPassword(credentials)
    setBusy(false)
    if (error) setMessage(authErrorMessage(error))
    else if (signUp && data.user && !data.user.identities?.length) setMessage('Cet e-mail a déjà un compte.')
    else if (!data.session) setMessage('Compte créé. Ouvrez l’e-mail de confirmation, puis connectez-vous.')
  }

  async function forgot() {
    if (!supabase || !email.trim()) return setMessage('Écrivez d’abord votre e-mail.')
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
    setMessage(error ? authErrorMessage(error) : 'Si ce compte existe, un e-mail de réinitialisation a été envoyé.')
  }

  return (
    <div className="space-y-4">
      <form onSubmit={(e) => void submit(e)} className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="text-lg font-semibold">{signUp ? 'Créer un compte' : 'Connexion'}</h2>
        <label className="block text-sm font-medium">
          E-mail
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 text-base"
          />
        </label>
        <label className="block text-sm font-medium">
          Mot de passe
          <input
            type="password"
            required
            minLength={signUp ? 8 : undefined}
            autoComplete={signUp ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 text-base"
          />
        </label>
        {message && (
          <p role="alert" className="text-sm text-red-700">
            {message}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !online}
          className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Patientez…' : signUp ? "S'inscrire" : 'Se connecter'}
        </button>
        <button
          type="button"
          onClick={() => {
            setSignUp(!signUp)
            setMessage('')
          }}
          className="w-full py-2 text-sm text-emerald-800 underline"
        >
          {signUp ? "J'ai déjà un compte" : 'Créer un compte'}
        </button>
        {!signUp && <button type="button" onClick={() => void forgot()} className="w-full py-2 text-sm text-slate-600 underline">Mot de passe oublié ?</button>}
      </form>
      {!online && <SupabaseStatus />}
    </div>
  )
}
