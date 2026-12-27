import { useInstallPrompt } from '../lib/installPrompt'

/** Affiché seulement quand Chrome autorise l'installation. */
export default function InstallButton() {
  const { canInstall, install } = useInstallPrompt()
  if (!canInstall) return null

  return (
    <button
      type="button"
      onClick={() => void install()}
      className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white active:bg-emerald-800"
    >
      Installer l'application
    </button>
  )
}
