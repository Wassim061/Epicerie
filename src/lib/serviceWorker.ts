// Seul endroit qui enregistre le mode hors ligne. Jamais en développement ni dans l'aperçu Lovable.
const SW_URL = '/sw.js'
const PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/
const DEV_LABEL = 'project--e80b2921-981d-493b-9561-a26b76173ec1-dev'

function refused(): boolean {
  if (!import.meta.env.PROD || window.self !== window.top) return true
  if (new URLSearchParams(window.location.search).get('sw') === 'off') return true
  const host = window.location.hostname.toLowerCase()
  const within = (zone: string) => host === zone || host.endsWith(`.${zone}`)
  if (['lovable.app', 'gpt-eng.com', 'gptengineer.run'].some(within)) {
    const label = host.split('.')[0] ?? ''
    if (PREVIEW_LABEL.test(label) || label === DEV_LABEL) return true
  }
  return ['lovableproject.com', 'lovableproject-dev.com', 'beta.lovable.dev'].some(within)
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
