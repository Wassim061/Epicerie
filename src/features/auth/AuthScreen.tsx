import { useState, type FormEvent } from 'react'
import { BusyButton, Notice, TextField } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import AuthShell, { PasswordField } from './AuthShell'
import { authErrorMessage } from './errors'

type Mode = 'signIn' | 'signUp' | 'forgot' | 'confirm' | 'recover'

const TEXT: Record<Mode, { title: string; description: string; action: string }> = {
  signIn: { title: 'Connexion', description: 'Entrez dans votre magasin.', action: 'Se connecter' },
  signUp: { title: 'Créer un compte', description: 'Vous confirmerez votre adresse par e-mail, puis vous nommerez votre magasin.', action: 'S’inscrire' },
  forgot: { title: 'Mot de passe oublié', description: 'Recevez un code par e-mail pour choisir un nouveau mot de passe.', action: 'Envoyer le code' },
  confirm: { title: 'Vérifiez votre e-mail', description: 'Saisissez le code reçu par e-mail.', action: 'Valider' },
  recover: { title: 'Nouveau mot de passe', description: 'Saisissez le code reçu et votre nouveau mot de passe.', action: 'Enregistrer' },
}

export default function AuthScreen() {
  const online = useOnlineStatus()
  const [mode, setMode] = useState<Mode>('signIn')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const [code, setCode] = useState('')
  const [who, setWho] = useState({ last_name: '', first_name: '', phone: '' })
  const [busy, setBusy] = useState(false)
  const fail = (text: string) => setMessage({ tone: 'danger', text })
  const go = (next: Mode) => { setMode(next); setMessage(null) }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage(null)
    const address = email.trim()
    if (mode === 'confirm' || mode === 'recover') {
      const { error } = await supabase.auth.verifyOtp({ email: address, token: code.trim(), type: mode === 'confirm' ? 'signup' : 'recovery' })
      if (error) fail('Code incorrect ou expiré.')
      else if (mode === 'recover') {
        const updated = await supabase.auth.updateUser({ password })
        if (updated.error) window.alert(authErrorMessage(updated.error))
      }
    } else if (mode === 'forgot') {
      const { error } = await supabase.auth.resetPasswordForEmail(address)
      if (error) fail(authErrorMessage(error))
      else { setPassword(''); setCode(''); setMode('recover') }
    } else {
      const credentials = { email: address, password }
      const { data, error } = mode === 'signUp'
        ? await supabase.auth.signUp({ ...credentials, options: { data: who } })
        : await supabase.auth.signInWithPassword(credentials)
      if (error?.code === 'email_not_confirmed') {
        // Adresse jamais confirmée : nouveau code et retour au champ de saisie.
        const resent = await supabase.auth.resend({ type: 'signup', email: address })
        setCode(''); setMode('confirm')
        if (resent.error) fail(authErrorMessage(resent.error))
      }
      else if (error) fail(authErrorMessage(error))
      else if (mode === 'signUp' && data.user && !data.user.identities?.length) fail('Cet e-mail a déjà un compte.')
      else if (!data.session) { setCode(''); setMode('confirm') }
    }
    setBusy(false)
  }

  const text = TEXT[mode]
  return (
    <AuthShell title={text.title} description={text.description}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        {!online && <Notice tone="warning">Hors ligne : la connexion à votre compte nécessite Internet.</Notice>}
        {mode === 'signUp' && ([['last_name', 'Nom', 'text'], ['first_name', 'Prénom', 'text'], ['phone', 'Numéro de téléphone', 'tel']] as const).map(([k, label, type]) => (
          <TextField key={k} label={label} type={type} required value={who[k]} onChange={(e) => setWho({ ...who, [k]: e.target.value })} />
        ))}
        <TextField label="E-mail" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {(mode === 'confirm' || mode === 'recover') && <TextField label="Code reçu par e-mail" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} />}
        {(mode === 'signIn' || mode === 'signUp' || mode === 'recover') && <PasswordField key={mode} label="Mot de passe" isNew={mode !== 'signIn'} value={password} onChange={setPassword} />}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        <BusyButton type="submit" size="lg" className="w-full" busy={busy} disabled={!online}>{text.action}</BusyButton>
        {mode === 'signIn' ? (
          <div className="space-y-1 pt-2">
            <Button type="button" variant="outline" size="lg" className="w-full" onClick={() => go('signUp')}>Créer un compte</Button>
            <div className="flex flex-col items-center pt-3">
              <Button type="button" variant="link" onClick={() => go('forgot')}>Mot de passe oublié ?</Button>
            </div>
          </div>
        ) : <Button type="button" variant="ghost" className="w-full" onClick={() => go('signIn')}>Retour à la connexion</Button>}
      </form>
    </AuthShell>
  )
}
