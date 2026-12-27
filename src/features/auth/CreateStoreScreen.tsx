import { useState, type FormEvent } from 'react'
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
    if (!supabase || busy || !name.trim()) return
    setBusy(true)
    setMessage('')
    const { data, error } = await supabase.rpc('create_store', { p_name: name.trim() })
    setBusy(false)
    if (error) setMessage(`Impossible de créer le magasin : ${error.message}`)
    else onCreated(data as Store)
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="text-lg font-semibold">Votre magasin</h2>
      <label className="block text-sm font-medium">
        Nom du magasin
        <input
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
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
        disabled={busy || !online || !name.trim()}
        className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white disabled:opacity-50"
      >
        {busy ? 'Création…' : 'Créer mon magasin'}
      </button>
    </form>
  )
}
