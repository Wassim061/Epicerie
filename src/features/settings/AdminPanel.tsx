import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'

interface User { id: string; email: string; store_name: string | null }

const box = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base'

/** Visible uniquement pour un administrateur (vérifié par le serveur). */
export default function AdminPanel() {
  const online = useOnlineStatus()
  const [users, setUsers] = useState<User[] | null>(null)
  const [userId, setUserId] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!supabase || !online) return
    // Pour un compte normal, la fonction renvoie une erreur et rien n'est affiché.
    void supabase.rpc('admin_list_users').then(({ data, error }) => setUsers(error ? null : (data as User[])))
  }, [online])

  if (!users) return null

  async function reset() {
    const user = users?.find((u) => u.id === userId)
    if (!supabase || !user || password.length < 8) return setMessage('Choisissez un compte et au moins 8 caractères.')
    if (!window.confirm(`Changer le mot de passe de ${user.email} ?`)) return
    const { error } = await supabase.rpc('admin_reset_password', { p_user: userId, p_password: password })
    if (error) return setMessage(`Erreur : ${error.message}`)
    setPassword('')
    setMessage('Mot de passe changé. Donnez-le à la personne, qui le modifiera ensuite dans Paramètres.')
  }

  return (
    <section className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Administration : récupérer un compte</h2>
      <select aria-label="Compte" className={box} value={userId} onChange={(e) => setUserId(e.target.value)}>
        <option value="">Choisir un compte</option>
        {users.map((u) => <option key={u.id} value={u.id}>{u.email}{u.store_name && ` (${u.store_name})`}</option>)}
      </select>
      <input type="text" autoComplete="off" placeholder="Mot de passe provisoire" className={box} value={password} onChange={(e) => setPassword(e.target.value)} />
      <button type="button" disabled={!online} onClick={() => void reset()} className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white disabled:opacity-50">
        Réinitialiser le mot de passe
      </button>
      {message && <p role="status" className="text-sm">{message}</p>}
    </section>
  )
}
