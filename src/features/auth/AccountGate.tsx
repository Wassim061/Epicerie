import { useEffect, useState, type ReactNode } from 'react'
import { readCache, writeCache } from '../../lib/localCache'
import { supabase } from '../../lib/supabase'
import { Button } from '../../components/ui/button'
import AuthShell from './AuthShell'
import RecoverStore from './RecoverStore'

interface Account { allowed: boolean; blocked: boolean; approved: boolean; trial_ends_at: string; legacy_pending?: boolean }

/** Bloque l'application si l'essai est terminé ou le compte bloqué. Hors ligne : dernière réponse connue. */
export default function AccountGate({ userId, children }: { userId: string; children: ReactNode }) {
  const key = `epicerie-account:${userId}`
  const [account, setAccount] = useState(() => readCache<Account>(key))

  useEffect(() => {
    const check = () => void supabase.rpc('my_account').then(({ data, error }) => {
      if (error || !data) return
      writeCache(key, data)
      setAccount(data as unknown as Account)
    })
    check()
    const timer = setInterval(check, 60_000)
    window.addEventListener('online', check)
    return () => { clearInterval(timer); window.removeEventListener('online', check) }
  }, [key])

  if (account?.legacy_pending) return <RecoverStore />
  const expired = account && !account.approved && new Date(account.trial_ends_at) <= new Date()
  if (!account || (!account.blocked && !expired && account.allowed)) return children
  return (
    <AuthShell title={account.blocked ? 'Compte bloqué' : 'Période d’essai terminée'}
      description={`Contactez l’administrateur pour ${account.blocked ? 'débloquer votre compte' : 'payer et activer votre compte'}. Vos données sont conservées.`}>
      <div className="space-y-2">
        <Button size="lg" className="w-full" onClick={() => window.location.reload()}>Vérifier à nouveau</Button>
        <Button size="lg" variant="ghost" className="w-full" onClick={() => void supabase.auth.signOut()}>Se déconnecter</Button>
      </div>
    </AuthShell>
  )
}
