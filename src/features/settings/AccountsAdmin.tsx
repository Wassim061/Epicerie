import { createClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Drawer, Row as Item, field } from '../../components/ui/kit'
import { supabase } from '../../lib/supabase'

interface Row { id: string; email: string; store_name: string | null; verified: boolean; blocked: boolean; approved: boolean; trial_ends_at: string; created_at?: string; last_sign_in_at?: string | null }

const state = (r: Row) => r.blocked ? 'Bloqué' : r.approved ? 'À vie' : new Date(r.trial_ends_at) > new Date() ? `Essai jusqu’au ${new Date(r.trial_ends_at).toLocaleDateString('fr')}` : 'Essai expiré'

/** Visible uniquement pour l'administrateur (vérifié par le serveur). */
export default function AccountsAdmin() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [search, setSearch] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [openId, setOpenId] = useState('')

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

  const when = (d?: string | null) => (d ? new Date(d).toLocaleString('fr', { dateStyle: 'medium', timeStyle: 'short' }) : '—')
  const open = rows.find((r) => r.id === openId)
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
        <Item key={r.id} title={r.store_name ?? r.email} detail={<>{r.email}<span className="block font-semibold">{state(r)}</span></>} onClick={() => { setMessage(''); setOpenId(r.id) }} />
      ))}
      {open && (
        <Drawer title={open.store_name ?? 'Compte'} onClose={() => setOpenId('')}>
          <dl className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
            {[['E-mail', open.email], ['État', state(open)], ['E-mail confirmé', open.verified ? 'Oui' : 'Non'], ['Compte créé le', when(open.created_at)], ['Dernière connexion', when(open.last_sign_in_at)]].map(([label, value]) => (
              <div key={label} className="py-3"><dt className="text-xs text-slate-500">{label}</dt><dd className="break-all font-semibold">{value}</dd></div>
            ))}
          </dl>
          {!open.approved && <button type="button" className={`${button} w-full bg-emerald-700 text-white`} onClick={() => void act(open, 'approve')}>Valider à vie (payé)</button>}
          <button type="button" className={`${button} w-full bg-white`} onClick={() => void act(open, open.blocked ? 'unblock' : 'block')}>{open.blocked ? 'Débloquer' : 'Bloquer'}</button>
          <button type="button" className={`${button} w-full border-red-300 text-red-700`} onClick={() => void act(open, 'delete')}>Supprimer le compte</button>
          {message && <p role="status">{message}</p>}
        </Drawer>
      )}
    </section>
  )
}
