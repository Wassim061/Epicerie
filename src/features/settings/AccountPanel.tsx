import { confirmAction } from '../../components/shop/confirm'
import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { Notice, Panel } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import { supabase } from '../../lib/supabase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'

export default function AccountPanel({ email, pending = 0 }: { email: string; pending?: number }) {
  const online = useOnlineStatus()
  const [message, setMessage] = useState('')

  async function signOut() {
    if (!supabase) return
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) setMessage('Déconnexion impossible. Réessayez.')
  }

  return (
    <Panel title="Mon compte">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><p className="text-[13px] text-muted-foreground">Connecté avec</p><p className="text-sm font-medium break-all">{email}</p></div>
        <Button variant="outline" onClick={() => void (async () => { if (await confirmAction({ title: 'Se déconnecter ?', description: 'Il faudra Internet pour vous reconnecter.', action: 'Se déconnecter' })) await signOut() })()} disabled={!online || pending > 0}><LogOut />Se déconnecter</Button>
      </div>
      {!online && <p className="mt-3 text-[13px] text-muted-foreground">La déconnexion nécessite Internet.</p>}
      {pending > 0 && <p className="mt-3 text-[13px] text-muted-foreground">Déconnexion possible après la synchronisation ({pending} en attente).</p>}
      {message && <div className="mt-3"><Notice tone="danger">{message}</Notice></div>}
    </Panel>
  )
}
