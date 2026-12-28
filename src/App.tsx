import { useState, type ReactNode } from 'react'
import ConnectionBadge from './components/ConnectionBadge'
import InstallButton from './components/InstallButton'
import SupabaseStatus from './components/SupabaseStatus'
import UpdateBanner from './components/UpdateBanner'
import AccountGate from './features/auth/AccountGate'
import NewPassword from './features/auth/NewPassword'
import AccountsAdmin from './features/settings/AccountsAdmin'
import AuthScreen from './features/auth/AuthScreen'
import CreateStoreScreen from './features/auth/CreateStoreScreen'
import { useAuth, type Identity } from './features/auth/useAuth'
import { useStore } from './features/auth/useStore'
import AccountPanel from './features/settings/AccountPanel'
import AdminPanel from './features/settings/AdminPanel'
import PasswordPanel from './features/settings/PasswordPanel'
import Workspace from './features/Workspace'
import { supabaseConfigError } from './lib/supabase'

function Layout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <header className="flex items-center justify-between gap-3 bg-emerald-700 px-4 py-3 text-white">
        <h1 className="truncate text-lg font-semibold">{title}</h1>
        <div className="shrink-0">
          <ConnectionBadge />
        </div>
      </header>
      <main className="flex-1 space-y-4 p-4">
        {children}
        <InstallButton />
      </main>
      <UpdateBanner />
    </div>
  )
}

function Home({ identity }: { identity: Identity }) {
  const { state, save, retry } = useStore(identity.userId)

  if (state.status === 'ready') {
    return <Workspace identity={identity} store={state.store} />
  }

  return (
    <Layout title="Épicerie">
      {state.status === 'loading' && <p className="text-sm">Chargement du magasin…</p>}
      {state.status === 'offline' && (
        <p className="rounded-2xl bg-white p-4 text-sm shadow-sm">
          Connectez-vous à Internet une première fois pour charger votre magasin.
        </p>
      )}
      {state.status === 'error' && (
        <div className="space-y-3 rounded-2xl bg-white p-4 text-sm shadow-sm">
          <p role="alert">Impossible de charger le magasin.</p>
          <button type="button" onClick={retry} className="rounded-lg bg-emerald-700 px-4 py-2 text-white">
            Réessayer
          </button>
        </div>
      )}
      {state.status === 'none' && <CreateStoreScreen onCreated={save} />}
      {state.status !== 'loading' && <AccountsAdmin />}
      {state.status !== 'loading' && <AdminPanel />}
      {state.status !== 'loading' && <PasswordPanel email={identity.email} />}
      {state.status !== 'loading' && <AccountPanel email={identity.email} />}
    </Layout>
  )
}

// Lu au chargement, avant que Supabase ne nettoie l'adresse.
const isRecovery = window.location.hash.includes('type=recovery')

export default function App() {
  const identity = useAuth()

  const [recovery, setRecovery] = useState(isRecovery)

  if (supabaseConfigError) {
    return (
      <Layout title="Épicerie">
        <SupabaseStatus />
      </Layout>
    )
  }
  if (!identity) {
    return (
      <Layout title="Épicerie">
        <AuthScreen />
      </Layout>
    )
  }
  // key : un changement de compte repart d'un écran vierge.
  if (recovery) return <NewPassword onDone={() => setRecovery(false)} />
  return <AccountGate key={identity.userId} userId={identity.userId}><Home identity={identity} /></AccountGate>
}
