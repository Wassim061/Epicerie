import { useEffect, useState, type ReactNode } from 'react'
import { readCache, writeCache } from '../../lib/localCache'
import { supabase } from '../../lib/supabase'

interface Account { allowed: boolean; blocked: boolean; approved: boolean; trial_ends_at: string }

/** Bloque l'application si l'essai est terminé ou le compte bloqué. Hors ligne : dernière réponse connue. */
export default function AccountGate({ userId, children }: { userId: string; children: ReactNode }) {
  const key = `epicerie-account:${userId}`
  const [account, setAccount] = useState(() => readCache<Account>(key))

  useEffect(() => {
    const check = () => void supabase?.rpc('my_account').then(({ data, error }) => {
      if (error || !data) return
      writeCache(key, data)
      setAccount(data as Account)
    })
    check()
    const timer = setInterval(check, 60_000)
    window.addEventListener('online', check)
    return () => { clearInterval(timer); window.removeEventListener('online', check) }
  }, [key])

  const expired = account && !account.approved && new Date(account.trial_ends_at) <= new Date()
  if (!account || (!account.blocked && !expired && account.allowed)) return children
  return (
    <div className="mx-auto max-w-md space-y-3 p-6 text-center">
      <h1 className="text-xl font-bold">{account.blocked ? 'Compte bloqué' : 'Période d’essai terminée'}</h1>
      <p>Contactez l’administrateur pour {account.blocked ? 'débloquer votre compte' : 'payer et activer votre compte'}. Vos données sont conservées.</p>
      <button type="button" className="min-h-12 rounded-xl bg-emerald-700 px-4 font-semibold text-white" onClick={() => window.location.reload()}>Vérifier à nouveau</button>
      <button type="button" className="block w-full py-2 underline" onClick={() => void supabase?.auth.signOut()}>Se déconnecter</button>
    </div>
  )
}
