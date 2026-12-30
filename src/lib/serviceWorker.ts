// Seul endroit qui enregistre le mode hors ligne. Jamais en développement.
const SW_URL = '/sw.js'
function refused(): boolean {
  if (!import.meta.env.PROD || window.self !== window.top) return true
  return new URLSearchParams(window.location.search).get('sw') === 'off'
}

async function unregisterOurs() {
  for (const registration of await navigator.serviceWorker.getRegistrations()) {
    const worker = registration.active ?? registration.waiting ?? registration.installing
    if (worker && new URL(worker.scriptURL).pathname === SW_URL) await registration.unregister()
  }
}

let started = false

/** onUpdate reçoit la fonction qui applique la nouvelle version, après accord de l'utilisateur. */
export async function startServiceWorker(events: { onReady: () => void; onUpdate: (apply: () => void) => void }) {
  if (started || !('serviceWorker' in navigator)) return
  started = true
  if (refused()) return unregisterOurs()

  const hadController = navigator.serviceWorker.controller !== null
  const registration = await navigator.serviceWorker.register(SW_URL)

  const offer = (worker: ServiceWorker) => events.onUpdate(() => {
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
    worker.postMessage({ type: 'SKIP_WAITING' })
  })
  if (registration.waiting && hadController) offer(registration.waiting)
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && hadController) offer(worker)
    })
  })

  // La page ouverte avant l'installation doit aussi s'ouvrir hors ligne.
  try {
    const ready = await navigator.serviceWorker.ready
    const cache = await caches.open(`workbox-runtime-${ready.scope}`)
    if (!(await cache.match(window.location.pathname))) await cache.add(window.location.pathname)
    if (!hadController) events.onReady()
  } catch {
    // Le mode hors ligne sera prêt à la prochaine ouverture.
  }
}
