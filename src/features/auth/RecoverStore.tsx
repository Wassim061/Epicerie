import { useEffect, useState, type FormEvent } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { BusyButton, Notice } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import { recoverLegacyStore } from '../../lib/accounts.functions'
import { openedByEmailLink } from '../../lib/emailLink'
import { supabase } from '../../lib/supabase'
import AuthShell, { PasswordField } from './AuthShell'
import { authErrorMessage } from './errors'

/** Première visite d'un ancien utilisateur : e-mail vérifié, puis nouveau mot de passe. */
export default function RecoverStore() {
  const recover = useServerFn(recoverLegacyStore)
  const [verified, setVerified] = useState<boolean | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void supabase.auth.getClaims().then(({ data }) => {
      setEmail(data?.claims.email ?? '')
      setVerified(openedByEmailLink(data?.claims.amr))
    })
  }, [])

  async function sendLink() {
    setBusy(true)
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: window.location.origin } })
    setBusy(false)
    setMessage(error ? authErrorMessage(error) : 'Lien envoyé. Ouvrez l’e-mail sur cet appareil.')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const { error } = await recover({ data: { password } })
      if (error) return setMessage(error)
      // Le changement de mot de passe ferme les anciennes sessions.
      await supabase.auth.signInWithPassword({ email, password })
      window.location.reload()
    } catch {
      setMessage('Serveur injoignable. Réessayez.')
    } finally {
      setBusy(false)
    }
  }

  if (verified === null) return null
  return (
    <AuthShell title="Retrouvez votre accès" description={verified ? 'Votre e-mail est vérifié. Choisissez un nouveau mot de passe pour continuer.' : `Un accès existe déjà pour ${email}. Ouvrez le lien envoyé par e-mail pour le retrouver.`}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        {verified
          ? <><PasswordField label="Nouveau mot de passe" isNew value={password} onChange={setPassword} /><BusyButton type="submit" size="lg" className="w-full" busy={busy}>Continuer</BusyButton></>
          : <BusyButton size="lg" className="w-full" busy={busy} onClick={() => void sendLink()}>Recevoir le lien</BusyButton>}
        {message && <Notice tone={message.startsWith('Lien envoyé') ? 'success' : 'danger'}>{message}</Notice>}
        <Button variant="ghost" className="w-full" onClick={() => void supabase.auth.signOut()}>Se déconnecter</Button>
      </form>
    </AuthShell>
  )
}
