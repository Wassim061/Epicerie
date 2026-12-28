import { createClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { field } from '../../components/ui/kit'
import { supabase } from '../../lib/supabase'

interface Row { id: string; email: string; store_name: string | null; verified: boolean; blocked: boolean; approved: boolean; trial_ends_at: string }

const state = (r: Row) => r.blocked ? 'Bloqué' : r.approved ? 'À vie' : new Date(r.trial_ends_at) > new Date() ? `Essai jusqu’au ${new Date(r.trial_ends_at).toLocaleDateString('fr')}` : 'Essai expiré'

/** Visible uniquement pour l'administrateur (vérifié par le serveur). */
export default function AccountsAdmin() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [search, setSearch] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    const res = await supabase?.rpc('admin_list_accounts')
    setRows(!res || res.error ? null : (res.data as Row[]))
  }, [])
  useEffect(() => { void load() }, [load])
  if (!rows) return null

  async function act(row: Row, action: 'approve' | 'block' | 'unblock' | 'delete') {
    const labels = { approve: 'Valider à vie', block: 'Bloquer', unblock: 'Débloquer', delete: 'SUPPRIMER définitivement (avec toutes ses données)' }
    if (!window.confirm(`${labels[action]} : ${row.email} ?`)) return
    const res = await supabase!.rpc('admin_set_account', { p_user: row.id, p_action: action })
    setMessage(res.error ? `Erreur : ${res.error.message}` : 'Enregistré.')
    await load()
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    // Client séparé : la session de l'administrateur n'est pas remplacée.
    const other = createClient(import.meta.env.VITE_SUPABASE_URL!, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, storageKey: 'creation' } })
    const { data, error } = await other.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } })
    if (error) return setMessage(`Erreur : ${error.message}`)
    if (!data.user?.identities?.length) return setMessage('Cet e-mail a déjà un compte.')
    setMessage('Compte créé. La personne doit confirmer son e-mail.')
    setEmail('')
    setPassword('')
    await load()
  }

  const button = 'min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-semibold'
  return (
    <section className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Comptes clients ({rows.length})</h2>
      <details>
        <summary className="cursor-pointer text-emerald-800">+ Créer un compte</summary>
        <form className="mt-2 space-y-2" onSubmit={(e) => void create(e)}>
          <input type="email" required aria-label="E-mail" placeholder="E-mail" className={field} value={email} onChange={(e) => setEmail(e.target.value)} />
          <input required minLength={8} aria-label="Mot de passe provisoire" placeholder="Mot de passe provisoire" className={field} value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="submit" className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white">Créer</button>
        </form>
      </details>
      <input type="search" aria-label="Rechercher un compte" placeholder="Rechercher" className={field} value={search} onChange={(e) => setSearch(e.target.value)} />
      {message && <p role="status" className="text-sm">{message}</p>}
      {rows.filter((r) => `${r.email} ${r.store_name ?? ''}`.toLowerCase().includes(search.toLowerCase())).map((r) => (
        <div key={r.id} className="space-y-2 border-t border-slate-200 pt-2">
          <p className="break-all font-semibold">{r.email}<small className="block font-normal text-slate-500">{r.store_name} · {state(r)}{!r.verified && ' · e-mail non confirmé'}</small></p>
          <div className="flex flex-wrap gap-2">
            {!r.approved && <button type="button" className={`${button} bg-emerald-700 text-white`} onClick={() => void act(r, 'approve')}>Valider (payé)</button>}
            <button type="button" className={button} onClick={() => void act(r, r.blocked ? 'unblock' : 'block')}>{r.blocked ? 'Débloquer' : 'Bloquer'}</button>
            <button type="button" className={`${button} text-red-700`} onClick={() => void act(r, 'delete')}>Supprimer</button>
          </div>
        </div>
      ))}
    </section>
  )
}
