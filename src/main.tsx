import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import SupabaseStatus from './components/SupabaseStatus'
import { Toaster } from './components/ui/sonner'
import EpicerieApp from './features/EpicerieApp'
import ResetPassword from './features/auth/ResetPassword'
import { listenForInstallPrompt } from './lib/installPrompt'
import { supabaseConfigError } from './lib/supabase'
import './styles.css'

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

const root = document.getElementById('root')
if (!root) throw new Error('Élément #root introuvable')

listenForInstallPrompt()
createRoot(root).render(
  <StrictMode>
    <Root />
    <Toaster position="top-center" duration={2500} visibleToasts={2} />
  </StrictMode>,
)
