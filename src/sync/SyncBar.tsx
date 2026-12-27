import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useSyncExternalStore } from 'react'
import type { EpicerieDB } from '../db/db'
import { useOnlineStatus } from '../lib/useOnlineStatus'
import { discardOperation, getSyncStatus, subscribeSync, syncNow } from './sync'

export default function SyncBar({ db }: { db: EpicerieDB }) {
  const online = useOnlineStatus()
  const status = useSyncExternalStore(subscribeSync, getSyncStatus)
  const operations = useLiveQuery(() => db.outbox.orderBy('seq').toArray(), [db]) ?? []
  const pending = operations.length
  const refused = operations.find((op) => op.error !== null && op.type !== 'create_sale')

  useEffect(() => {
    if (!online) return
    const run = () => {
      if (document.visibilityState === 'visible') void syncNow(db)
    }
    run()
    document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [db, online])

  useEffect(() => {
    if (!online || pending === 0) return
    void syncNow(db)
    const timer = window.setInterval(() => void syncNow(db), 30_000)
    return () => window.clearInterval(timer)
  }, [db, online, pending])

  let text = 'Synchronisation terminée'
  if (!online) text = 'Hors ligne'
  else if (status.state === 'syncing') text = 'Synchronisation en cours…'
  else if (status.state === 'error') text = 'Erreur de synchronisation'
  else if (pending > 0 || status.state === 'idle') text = 'En attente de synchronisation'

  const failed = online && status.state === 'error'

  return (
    <div role="status" className={`px-4 py-2 text-sm ${failed ? 'bg-red-100 text-red-800' : 'bg-emerald-50 text-emerald-900'}`}>
      <p>
        {text}
        {pending > 0 && ` · ${pending} en attente`}
      </p>
      {failed && (
        <div className="mt-1 space-y-2">
          <p>{status.message}</p>
          <div className="flex gap-4">
            <button type="button" onClick={() => void syncNow(db)} className="py-1 font-semibold underline">
              Réessayer
            </button>
            {refused && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Abandonner la modification refusée ?')) void discardOperation(db, refused.seq)
                }}
                className="py-1 underline"
              >
                Abandonner la modification
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
