import { useState, type FormEvent } from 'react'
import { BusyButton, Notice } from '../../components/shop/kit'
import { supabase } from '../../lib/supabase'
import AuthShell, { PasswordField } from './AuthShell'
import { authErrorMessage } from './errors'

export default function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    const res = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (res.error) setMessage(authErrorMessage(res.error))
    else onDone()
  }

  return (
    <AuthShell title="Nouveau mot de passe" description="Il remplace l’ancien sur tous vos appareils.">
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <PasswordField label="Nouveau mot de passe" isNew value={password} onChange={setPassword} />
        {message && <Notice tone="danger">{message}</Notice>}
        <BusyButton type="submit" size="lg" className="w-full" busy={busy}>Enregistrer</BusyButton>
      </form>
    </AuthShell>
  )
}
