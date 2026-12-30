import { useEffect, useState, type FormEvent } from 'react'
import { Notice, Panel, TextField } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import { disableProtection, enableProtection, finishPending, unsentCount, wipeDevice } from './protect'
import { lockVault, replaceSecret, unlock, VAULT_KEY, vaultActive } from './vault'

export const IDLE = 5 * 60_000
export const isIdle = (last: number, now: number) => now - last >= IDLE
const secretInput = { type: 'password', autoComplete: 'off' } as const
const reason = (e: unknown) => (e instanceof Error ? e.message : 'Échec.')

/** Après inactivité : la clé est effacée et la page rechargée, pour vider aussi les données en mémoire. */
export function IdleLock() {
  useEffect(() => {
    let last = Date.now()
    const check = () => { if (vaultActive() && isIdle(last, Date.now())) { lockVault(); window.location.reload() } }
    const active = () => { check(); last = Date.now() }
    const other = (e: StorageEvent) => { if (e.key === VAULT_KEY && (!e.oldValue || !e.newValue)) window.location.reload() }
    const events = ['pointerdown', 'keydown', 'scroll']
    events.forEach((e) => window.addEventListener(e, active, true))
    window.addEventListener('storage', other)
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, 5000)
    return () => { events.forEach((e) => window.removeEventListener(e, active, true)); window.removeEventListener('storage', other); document.removeEventListener('visibilitychange', check); clearInterval(timer) }
  }, [])
  return null
}

export function UnlockScreen({ onUnlocked }: { onUnlocked: () => void }) {
  const [mode, setMode] = useState<'pin' | 'recovery'>('pin')
  const [secret, setSecret] = useState('')
  const [next, setNext] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const key = 'epicerie-pin-tries'
    const tries = JSON.parse(localStorage.getItem(key) ?? '{"n":0,"until":0}') as { n: number; until: number }
    if (Date.now() < tries.until) return setMessage('Trop d’essais. Patientez.')
    setBusy(true)
    try {
      if (!(await unlock(secret, mode === 'recovery'))) {
        const n = tries.n + 1
        localStorage.setItem(key, JSON.stringify({ n, until: n >= 5 ? Date.now() + 30_000 * (n - 4) : 0 }))
        return setMessage('Code incorrect.')
      }
      if (mode === 'recovery') await replaceSecret(next)
      localStorage.removeItem(key)
      await finishPending()
      onUnlocked()
    } catch (e) { lockVault(); setMessage(reason(e)) } finally { setBusy(false) }
  }

  async function wipe() {
    const n = await unsentCount()
    const answer = window.prompt(`Tout effacer sur cet appareil ? ${n} opération(s) NON ENVOYÉE(S) seront perdues. Les données déjà synchronisées reviendront après connexion. Tapez EFFACER.`)
    if (answer !== 'EFFACER') return
    await wipeDevice()
    window.location.reload()
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="mx-auto mt-20 max-w-xs space-y-3 px-4">
      <TextField key={mode} label={mode === 'pin' ? 'Code PIN' : 'Code de secours'} autoFocus {...(mode === 'pin' ? secretInput : {})} value={secret} onChange={(e) => setSecret(e.target.value)} />
      {mode === 'recovery' && <TextField label="Nouveau PIN" {...secretInput} value={next} onChange={(e) => setNext(e.target.value)} />}
      {message && <Notice tone="danger">{message}</Notice>}
      <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Vérification…' : 'Déverrouiller'}</Button>
      <Button type="button" variant="ghost" className="w-full" onClick={() => { setMode(mode === 'pin' ? 'recovery' : 'pin'); setSecret(''); setMessage('') }}>{mode === 'pin' ? 'PIN oublié' : 'Revenir au PIN'}</Button>
      {mode === 'recovery' && <Button type="button" variant="ghost" className="w-full" onClick={() => void wipe()}>Code de secours perdu : effacer l’appareil</Button>}
    </form>
  )
}

export function PinPanel() {
  const [active, setActive] = useState(vaultActive)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [recovery, setRecovery] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(action: 'enable' | 'change' | 'disable') {
    setBusy(true); setMessage('')
    try {
      if (action !== 'enable' && !(await unlock(current))) throw new Error('Code actuel incorrect.')
      if (action !== 'disable' && next !== confirm) throw new Error('Les deux codes sont différents.')
      if (action === 'enable') setRecovery(await enableProtection(next))
      else if (action === 'change') await replaceSecret(next)
      else await disableProtection()
      setActive(vaultActive()); setCurrent(''); setNext(''); setConfirm('')
      setMessage(action === 'disable' ? 'Chiffrement désactivé.' : 'Enregistré.')
    } catch (e) { setMessage(reason(e)) } finally { setBusy(false) }
  }

  return (
    <Panel title="Chiffrement de cet appareil" description="4 ou 6 chiffres verrouillent l’écran mais résistent peu à une copie des fichiers. Une phrase longue protège bien mieux.">
      <div className="space-y-3">
        {recovery && <Notice tone="warning">Code de secours, affiché une seule fois. Notez-le hors de cet appareil : <b className="block font-mono break-all">{recovery}</b><Button size="sm" variant="outline" onClick={() => setRecovery('')}>Je l’ai noté</Button></Notice>}
        {active && <TextField label="Code actuel" {...secretInput} value={current} onChange={(e) => setCurrent(e.target.value)} />}
        <TextField label={active ? 'Nouveau code' : 'Code (chiffres ou phrase)'} {...secretInput} value={next} onChange={(e) => setNext(e.target.value)} />
        <TextField label="Confirmer le code" {...secretInput} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {message && <Notice tone="warning">{message}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void run(active ? 'change' : 'enable')}>{active ? 'Changer le code' : 'Activer le chiffrement'}</Button>
          {active && <Button variant="outline" disabled={busy} onClick={() => void run('disable')}>Désactiver</Button>}
        </div>
      </div>
    </Panel>
  )
}
