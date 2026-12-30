import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { BusyButton, Notice, Panel, TextField } from '../../components/shop/kit'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { authErrorMessage } from '../auth/errors'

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
    if (!error) ({ error } = await supabase.auth.updateUser({ password: next, current_password: current }))
    setBusy(false)
    if (error) return setMessage(authErrorMessage(error))
    setCurrent(''); setNext(''); setConfirm('')
    toast.success('Mot de passe modifié.')
  }

  const short = next !== '' && next.length < 8
  return (
    <Panel title="Mot de passe" description="8 caractères au minimum.">
      <form onSubmit={(e) => void submit(e)} className="max-w-sm space-y-4">
        <TextField label="Mot de passe actuel" type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        <TextField label="Nouveau mot de passe" type="password" required minLength={8} autoComplete="new-password" value={next} error={short ? 'Encore trop court' : undefined} onChange={(e) => setNext(e.target.value)} />
        <TextField label="Confirmer le nouveau" type="password" required minLength={8} autoComplete="new-password" value={confirm} error={confirm && confirm !== next ? 'Différent du nouveau mot de passe' : undefined} onChange={(e) => setConfirm(e.target.value)} />
        {message && <Notice tone="danger">{message}</Notice>}
        <BusyButton type="submit" busy={busy} disabled={!online}>Modifier le mot de passe</BusyButton>
      </form>
    </Panel>
  )
}
