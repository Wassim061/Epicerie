import { useSyncExternalStore } from 'react'

// Événement propre à Chrome, absent des types TypeScript standards.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

function setDeferred(event: BeforeInstallPromptEvent | null) {
  deferred = event
  listeners.forEach((listener) => listener())
}

// Appelée par la page d'accueil : l'événement peut arriver avant l'affichage de l'application.
export function listenForInstallPrompt() {
  const offered = (event: Event) => {
    event.preventDefault()
    setDeferred(event as BeforeInstallPromptEvent)
  }
  const installed = () => setDeferred(null)
  window.addEventListener('beforeinstallprompt', offered)
  window.addEventListener('appinstalled', installed)
  return () => {
    window.removeEventListener('beforeinstallprompt', offered)
    window.removeEventListener('appinstalled', installed)
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useInstallPrompt() {
  const event = useSyncExternalStore(subscribe, () => deferred)

  async function install() {
    if (!event) return
    await event.prompt()
    await event.userChoice
    setDeferred(null) // un événement ne sert qu'une fois
  }

  return { canInstall: event !== null, install }
}
