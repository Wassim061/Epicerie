import { useSyncExternalStore } from 'react'
import { Button } from './ui/button'
import { startServiceWorker } from '../lib/serviceWorker'

interface State { ready: boolean; apply: (() => void) | null }

let state: State = { ready: false, apply: null }
const listeners = new Set<() => void>()
const set = (next: State) => { state = next; listeners.forEach((l) => l()) }

function subscribe(listener: () => void) {
  listeners.add(listener)
  void startServiceWorker({
    onReady: () => set({ ...state, ready: true }),
    onUpdate: (apply) => set({ ...state, apply }),
  }).catch(() => {})
  return () => { listeners.delete(listener) }
}

/** La mise à jour attend l'accord de l'utilisateur : pas de rechargement en pleine vente. */
export default function UpdateBanner() {
  const { ready, apply } = useSyncExternalStore(subscribe, () => state)
  if (!ready && !apply) return null

  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(5rem_+_env(safe-area-inset-bottom))] z-40 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 pl-4 text-sm shadow-lg sm:right-4 sm:left-auto sm:max-w-md md:bottom-4">
      <p>{apply ? 'Une nouvelle version est disponible.' : 'L’application fonctionne maintenant hors ligne.'}</p>
      <div className="ml-auto flex gap-2">
        <Button variant="ghost" size="sm" onClick={() => set({ ready: false, apply: null })}>{apply ? 'Plus tard' : 'OK'}</Button>
        {apply && <Button size="sm" onClick={apply}>Mettre à jour</Button>}
      </div>
    </div>
  )
}
