import { confirmAction } from '../../components/shop/confirm'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Notice, TextField } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import { readCache, writeCache } from '../../lib/localCache'
import { supabase } from '../../lib/supabase'
import AuthShell from './AuthShell'
import { evaluate, type Account, type License } from './license'

/** Essai, achat et blocage. Les données restent sur l'appareil dans tous les cas. */
export default function AccountGate({ userId, children }: { userId: string; children: ReactNode }) {
  const key = `epicerie-account:${userId}`
  const [license, setLicense] = useState<License | null>(() => {
    const cached = readCache<License & Account>(key)
    if (!cached) return null
    // Ancien format (avant la licence hors ligne).
    return cached.account ? cached : { account: cached, checkedAt: Date.now(), seen: Date.now() }
  })
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')

  const check = useCallback(async () => {
    const { data, error } = await supabase.rpc('my_account')
    const now = Date.now()
    if (!error && data) {
      const next = { account: data as unknown as Account, checkedAt: now, seen: now }
      writeCache(key, next)
      setLicense(next)
    } else setLicense((old) => {
      if (!old) return old
      const next = { ...old, seen: Math.max(old.seen, now) }
      writeCache(key, next)
      return next
    })
  }, [key])

  useEffect(() => {
    void check()
    const timer = setInterval(() => void check(), 60_000)
    window.addEventListener('online', check)
    return () => { clearInterval(timer); window.removeEventListener('online', check) }
  }, [check])

  async function call(name: 'set_phone' | 'request_purchase', args?: { p_phone: string }) {
    const { error } = await supabase.rpc(name as 'my_account', args as never)
    setMessage(error ? `Échec (Internet ?) : ${error.message}` : '')
    await check()
  }

  // Sans licence enregistrée (données effacées) : une connexion est nécessaire.
  if (!license && navigator.onLine) return children
  const { state, daysLeft } = license ? evaluate(license, Date.now()) : { state: 'verify' as const, daysLeft: null }
  const signOut = <Button type="button" variant="ghost" className="w-full" onClick={() => void (async () => { if (await confirmAction({ title: 'Se déconnecter ?', description: 'Il faudra Internet pour vous reconnecter.', action: 'Se déconnecter' })) await supabase.auth.signOut() })()}>Se déconnecter</Button>

  if (state === 'ok' && license?.account.needs_phone && navigator.onLine) {
    return (
      <AuthShell title="Votre numéro de téléphone" description="Il est enregistré avec votre compte pour l’essai de 15 jours et l’activation.">
        <form className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); void call('set_phone', { p_phone: phone }) }}>
          <TextField label="Téléphone du propriétaire" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
          {message && <Notice tone="danger">{message}</Notice>}
          <Button type="submit" size="lg" className="w-full">Continuer</Button>
          {signOut}
        </form>
      </AuthShell>
    )
  }
  if (state === 'ok') {
    return (
      <>
        {daysLeft !== null && <p role="status" className="bg-warning-soft px-4 py-1.5 text-center text-sm text-warning">Essai gratuit : {daysLeft} jour{daysLeft > 1 ? 's' : ''} restant{daysLeft > 1 ? 's' : ''}</p>}
        {children}
      </>
    )
  }
  const [title, description] = {
    expired: ['Votre essai est terminé', 'Voulez-vous acheter l’application et continuer à l’utiliser ? Vos données sont conservées.'],
    blocked: ['Compte bloqué', 'Contactez l’administrateur. Vos données sont conservées.'],
    verify: ['Vérification nécessaire', 'Connectez-vous à Internet et vérifiez la date de l’appareil.'],
  }[state]
  return (
    <AuthShell title={title!} description={description!}>
      <div className="space-y-2">
        {state === 'expired' && (license?.account.purchase_requested
          ? <Notice tone="warning">Demande envoyée. L’administrateur vous contactera pour l’activation.</Notice>
          : <Button size="lg" className="w-full" onClick={() => void call('request_purchase')}>Oui, je veux acheter</Button>)}
        {message && <Notice tone="danger">{message}</Notice>}
        <Button size="lg" variant="outline" className="w-full" onClick={() => void check()}>Vérifier à nouveau</Button>
        {signOut}
      </div>
    </AuthShell>
  )
}
