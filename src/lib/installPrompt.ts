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

// Écoute dès le chargement : l'événement peut arriver avant l'affichage de React.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  setDeferred(event as BeforeInstallPromptEvent)
})
window.addEventListener('appinstalled', () => setDeferred(null))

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
