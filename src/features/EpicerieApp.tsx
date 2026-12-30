import Help from './help/Help'
import { useState } from 'react'
import { ConfirmHost } from '../components/shop/confirm'
import Logo from '../components/shop/Logo'
import { Button } from '../components/ui/button'
import AccountGate from './auth/AccountGate'
import AuthScreen from './auth/AuthScreen'
import AuthShell from './auth/AuthShell'
import CreateStoreScreen from './auth/CreateStoreScreen'
import { useAuth, type Identity } from './auth/useAuth'
import { useStore } from './auth/useStore'
import AccountPanel from './settings/AccountPanel'
import AccountsAdmin from './settings/AccountsAdmin'
import PasswordPanel from './settings/PasswordPanel'
import { useIsAdmin } from './settings/useIsAdmin'
import Workspace from './Workspace'

function Home({ identity }: { identity: Identity }) {
  const { state, save, retry } = useStore(identity.userId)
  const isAdmin = useIsAdmin(identity.userId)
  const [manage, setManage] = useState(false)

  if (state.status === 'ready') return <Workspace identity={identity} store={state.store} isAdmin={isAdmin} />
  if (state.status === 'loading') return <div role="status" aria-label="Chargement du magasin" className="grid min-h-dvh place-items-center"><Logo className="size-10 animate-pulse" /></div>
  // Sans magasin, le compte et l'administration restent accessibles.
  if (manage) {
    return (
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
        <header className="flex items-center justify-between gap-3"><h1 className="text-xl font-semibold tracking-tight">{isAdmin ? 'Administration' : 'Mon compte'}</h1><Button variant="outline" onClick={() => setManage(false)}>Retour</Button></header>
        {isAdmin && <AccountsAdmin />}
        <AccountPanel email={identity.email} />
        <PasswordPanel email={identity.email} />
      </main>
    )
  }
  const text = {
    offline: ['Connexion nécessaire', 'Connectez-vous à Internet une première fois pour charger votre magasin.'],
    error: ['Magasin indisponible', 'Impossible de charger le magasin pour le moment.'],
    none: ['Créez votre magasin', 'Donnez-lui un nom. Vous pourrez le changer dans les paramètres.'],
  }[state.status]
  return (
    <AuthShell title={text[0] ?? ''} description={text[1] ?? ''}>
      <div className="space-y-3">
        {state.status === 'none' && <CreateStoreScreen onCreated={save} />}
        {state.status === 'error' && <Button size="lg" className="w-full" onClick={retry}>Réessayer</Button>}
        <Button variant="ghost" className="w-full" onClick={() => setManage(true)}>{isAdmin ? 'Administration et compte' : 'Mon compte'}</Button>
      </div>
    </AuthShell>
  )
}

export default function App() {
  const identity = useAuth()
  return (
    <>
      {/* key : un changement de compte repart d'un écran vierge. */}
      {identity ? <AccountGate key={`gate-${identity.userId}`} userId={identity.userId}><Home identity={identity} /></AccountGate> : <AuthScreen />}
      {identity && <Help key={`help-${identity.userId}`} userId={identity.userId} />}
      <ConfirmHost />
    </>
  )
}
