import { StrictMode, useState } from 'react'
import type { Root as ReactRoot } from 'react-dom/client'
import SupabaseStatus from './components/SupabaseStatus'
import { Toaster } from './components/ui/sonner'
import EpicerieApp from './features/EpicerieApp'
import ResetPassword from './features/auth/ResetPassword'
import { supabaseConfigError } from './lib/supabase'

// Lu au chargement, avant que Supabase ne nettoie l'adresse.
const isRecovery = window.location.pathname === '/reset-password' || window.location.hash.includes('type=recovery')

function Root() {
  const [recovery, setRecovery] = useState(isRecovery)

  if (supabaseConfigError) return <main className="mx-auto max-w-md p-4"><SupabaseStatus /></main>
  if (recovery) {
    return <ResetPassword onDone={() => { window.history.replaceState(null, '', '/'); setRecovery(false) }} />
  }
  return <EpicerieApp />
}

export default function boot(root: ReactRoot) {
  root.render(
    <StrictMode>
      <Root />
      <Toaster position="top-center" duration={2500} visibleToasts={2} />
    </StrictMode>,
  )
}
