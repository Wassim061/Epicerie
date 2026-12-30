import { useLiveQuery } from 'dexie-react-hooks'
import { Cloud, CloudAlert, CloudOff, RefreshCw } from 'lucide-react'
import { useEffect, useSyncExternalStore } from 'react'
import { confirmAction } from '../components/shop/confirm'
import { Notice, type Tone } from '../components/shop/kit'
import { Button } from '../components/ui/button'
import { cn } from '../lib/utils'
import type { EpicerieDB } from '../db/db'
import { useOnlineStatus } from '../lib/useOnlineStatus'
import { discardOperation, getSyncStatus, subscribeSync, syncNow, lastSyncAt } from './sync'

/** Envoie les opérations en attente et décrit l'état de la synchronisation. */
export function useSync(db: EpicerieDB) {
  const online = useOnlineStatus()
  const status = useSyncExternalStore(subscribeSync, getSyncStatus)
  const operations = useLiveQuery(() => db.outbox.orderBy('seq').toArray(), [db]) ?? []
  const pending = operations.length
  const refused = operations.find((op) => op.error !== null && op.type !== 'create_sale')

  useEffect(() => {
    if (!online) return
    const run = () => {
      // Retour sur l'application : pas de nouveau téléchargement avant une minute.
      if (document.visibilityState === 'visible' && Date.now() - lastSyncAt > 60_000) void syncNow(db)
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

  const failed = online && status.state === 'error'
  let text = 'À jour'
  let tone: Tone = 'success'
  if (!online) { text = 'Hors ligne'; tone = 'warning' }
  else if (status.state === 'syncing') { text = 'Synchronisation…'; tone = 'neutral' }
  else if (failed) { text = 'Erreur'; tone = 'danger' }
  else if (pending > 0 || status.state === 'idle') { text = 'En attente'; tone = 'neutral' }

  return { text, tone, pending, failed, refused, message: status.message, busy: online && status.state === 'syncing', retry: () => void syncNow(db), discard: (seq: number) => discardOperation(db, seq) }
}

type Sync = ReturnType<typeof useSync>
const ICONS = { success: Cloud, neutral: RefreshCw, warning: CloudOff, danger: CloudAlert }

export function SyncPill({ sync }: { sync: Sync }) {
  const Icon = ICONS[sync.tone]
  return (
    <span role="status" className={cn('num inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap', sync.tone === 'warning' ? 'bg-warning-soft text-warning' : sync.tone === 'danger' ? 'bg-danger-soft text-danger' : 'text-muted-foreground')}>
      <Icon aria-hidden="true" className={cn('size-3.5', sync.busy && 'animate-spin')} />
      <span className={sync.tone === 'success' || sync.busy ? 'max-sm:sr-only' : ''}>{sync.text}{sync.pending > 0 && ` · ${sync.pending} en attente`}</span>
    </span>
  )
}

export function SyncAlert({ sync }: { sync: Sync }) {
  if (!sync.failed) return null
  const { refused } = sync
  async function abandon(seq: number) {
    if (await confirmAction({ title: 'Abandonner la modification refusée ?', description: 'Elle est retirée de cet appareil et ne sera pas enregistrée.', action: 'Abandonner', destructive: true })) await sync.discard(seq)
  }
  return (
    <Notice tone="danger" action={
      <span className="flex gap-2">
        <Button size="sm" variant="outline" className="text-foreground" onClick={sync.retry}>Réessayer</Button>
        {refused && <Button size="sm" variant="ghost" onClick={() => void abandon(refused.seq)}>Abandonner la modification</Button>}
      </span>
    }><b className="font-medium">Erreur de synchronisation.</b> {sync.message}</Notice>
  )
}
