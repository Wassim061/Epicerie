import { useRegisterSW } from 'virtual:pwa-register/react'

export default function UpdateBanner() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!offlineReady && !needRefresh) return null

  function close() {
    setOfflineReady(false)
    setNeedRefresh(false)
  }

  return (
    <div role="alert" className="sticky bottom-0 m-3 rounded-2xl bg-slate-900 p-4 text-white shadow-lg">
      <p className="text-sm">
        {needRefresh ? 'Une nouvelle version est disponible.' : "L'application fonctionne maintenant hors ligne."}
      </p>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={close} className="rounded-lg px-4 py-2 text-sm">
          {needRefresh ? 'Plus tard' : 'OK'}
        </button>
        {needRefresh && (
          <button
            type="button"
            onClick={() => void updateServiceWorker(true)}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold"
          >
            Mettre à jour
          </button>
        )}
      </div>
    </div>
  )
}
