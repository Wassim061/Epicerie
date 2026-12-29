import { useState, type FormEvent } from 'react'
import { BusyButton, Notice, TextField } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import AuthShell, { PasswordField } from './AuthShell'
import { authErrorMessage } from './errors'

type Mode = 'signIn' | 'signUp' | 'forgot' | 'first'

const TEXT: Record<Mode, { title: string; description: string; action: string }> = {
  signIn: { title: 'Connexion', description: 'Entrez dans votre magasin.', action: 'Se connecter' },
  signUp: { title: 'Créer un compte', description: 'Vous confirmerez votre adresse par e-mail, puis vous nommerez votre magasin.', action: 'S’inscrire' },
  forgot: { title: 'Mot de passe oublié', description: 'Recevez un lien par e-mail pour choisir un nouveau mot de passe.', action: 'Envoyer le lien' },
  first: { title: 'Retrouver mon magasin', description: 'Vous utilisiez l’ancienne application ? Vérifiez votre e-mail, puis choisissez un nouveau mot de passe.', action: 'Recevoir le lien' },
}

export default function AuthScreen() {
  const online = useOnlineStatus()
  const [mode, setMode] = useState<Mode>('signIn')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const fail = (text: string) => setMessage({ tone: 'danger', text })
  const go = (next: Mode) => { setMode(next); setMessage(null) }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage(null)
    const address = email.trim()
    if (mode === 'forgot') {
      const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: `${window.location.origin}/reset-password` })
      if (error) fail(authErrorMessage(error))
      else setMessage({ tone: 'success', text: 'Si ce compte existe, un e-mail de réinitialisation a été envoyé.' })
    } else if (mode === 'first') {
      // Ancien utilisateur : le lien vérifie son e-mail, puis il choisit un mot de passe.
      const { error } = await supabase.auth.signInWithOtp({ email: address, options: { emailRedirectTo: window.location.origin } })
      if (error) fail(authErrorMessage(error))
      else setMessage({ tone: 'success', text: 'Lien envoyé. Ouvrez l’e-mail pour vérifier votre adresse.' })
    } else {
      const credentials = { email: address, password }
      const { data, error } = mode === 'signUp'
        ? await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: window.location.origin } })
        : await supabase.auth.signInWithPassword(credentials)
      if (error) fail(authErrorMessage(error))
      else if (mode === 'signUp' && data.user && !data.user.identities?.length) fail('Cet e-mail a déjà un compte.')
      else if (!data.session) setMessage({ tone: 'success', text: 'Compte créé. Ouvrez l’e-mail de confirmation, puis connectez-vous.' })
    }
    setBusy(false)
  }

  const text = TEXT[mode]
  return (
    <AuthShell title={text.title} description={text.description}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        {!online && <Notice tone="warning">Hors ligne : la connexion à votre compte nécessite Internet.</Notice>}
        <TextField label="E-mail" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {(mode === 'signIn' || mode === 'signUp') && <PasswordField key={mode} label="Mot de passe" isNew={mode === 'signUp'} value={password} onChange={setPassword} />}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        <BusyButton type="submit" size="lg" className="w-full" busy={busy} disabled={!online}>{text.action}</BusyButton>
        {mode === 'signIn' ? (
          <div className="space-y-1 pt-2">
            <Button variant="outline" size="lg" className="w-full" onClick={() => go('signUp')}>Créer un compte</Button>
            <div className="flex flex-col items-center pt-3">
              <Button variant="link" onClick={() => go('forgot')}>Mot de passe oublié ?</Button>
              <Button variant="link" className="h-auto min-h-9 text-center whitespace-normal" onClick={() => go('first')}>Vous utilisiez l’ancienne application ?</Button>
            </div>
          </div>
        ) : <Button variant="ghost" className="w-full" onClick={() => go('signIn')}>Retour à la connexion</Button>}
      </form>
    </AuthShell>
  )
}
