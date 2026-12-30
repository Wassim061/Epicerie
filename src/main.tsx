import { createRoot } from 'react-dom/client'
import { UnlockScreen } from './features/security/PinLock'
import { vaultActive } from './features/security/vault'
import { listenForInstallPrompt } from './lib/installPrompt'
import './styles.css'

const element = document.getElementById('root')
if (!element) throw new Error('Élément #root introuvable')
const root = createRoot(element)

// Supabase et l'application ne sont chargés qu'après le déverrouillage.
const start = () => void import('./boot').then((m) => m.default(root))

listenForInstallPrompt()
if (vaultActive()) root.render(<UnlockScreen onUnlocked={start} />)
else start()
