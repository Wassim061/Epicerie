import { useState, type FormEvent } from 'react'
import { BusyButton, Notice, TextField } from '../../components/shop/kit'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import type { Store } from './useStore'

export default function CreateStoreScreen({ onCreated }: { onCreated: (store: Store) => void }) {
  const online = useOnlineStatus()
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !name.trim()) return
    setBusy(true)
    setMessage('')
    const { data, error } = await supabase.rpc('create_store', { p_name: name.trim() })
    setBusy(false)
    if (error) setMessage(`Impossible de créer le magasin : ${error.message}`)
    else onCreated(data as Store)
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      <TextField label="Nom du magasin" required maxLength={80} autoComplete="organization" value={name} onChange={(e) => setName(e.target.value)} />
      {message && <Notice tone="danger">{message}</Notice>}
      <BusyButton type="submit" size="lg" className="w-full" busy={busy} disabled={!online || !name.trim()}>Créer mon magasin</BusyButton>
    </form>
  )
}
