import { Download } from 'lucide-react'
import { useInstallPrompt } from '../lib/installPrompt'
import { Button } from './ui/button'

/** Affiché seulement quand Chrome autorise l'installation. */
export default function InstallButton() {
  const { canInstall, install } = useInstallPrompt()
  if (!canInstall) return null
  return <Button variant="outline" className="w-full sm:w-auto" onClick={() => void install()}><Download />Installer l’application</Button>
}
