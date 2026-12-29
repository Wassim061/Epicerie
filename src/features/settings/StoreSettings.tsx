import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { askText, confirmAction } from '../../components/shop/confirm'
import { Panel, TextField } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import type { EpicerieDB } from '../../db/db'
import { writeCache } from '../../lib/localCache'
import { EXPIRY_KEY, expiryDays } from '../alerts/useAlerts'
import { queue } from '../manage/actions'

export default function StoreSettings({ db, name, onSaved }: { db: EpicerieDB; name: string; onSaved: (name: string) => void }) {
  const [value, setValue] = useState(name)
  const [days, setDays] = useState(String(expiryDays()))
  const categories = useLiveQuery(() => db.categories.filter((c) => !c.deleted_at).toArray(), [db]) ?? []

  async function rename(id: string, name: string) {
    const text = await askText({ title: 'Renommer la catégorie', action: 'Enregistrer', input: { label: 'Nom', value: name, validate: (v) => v.trim() ? null : 'Le nom est obligatoire.' } })
    const next = text?.trim()
    if (!next) return
    await db.transaction('rw', db.categories, db.outbox, async () => { await db.categories.update(id, { name: next }); await queue(db, 'upsert_category', { id, name: next }) })
  }

  async function remove(id: string, name: string) {
    if (!(await confirmAction({ title: `Supprimer « ${name} » ?`, description: 'Ses produits restent dans le magasin, sans catégorie.', action: 'Supprimer', destructive: true }))) return
    await db.transaction('rw', db.categories, db.products, db.outbox, async () => {
      await db.categories.delete(id)
      await db.products.filter((p) => p.category_id === id).modify({ category_id: null })
      await queue(db, 'delete_category', { id })
    })
  }

  async function saveName(event: FormEvent) {
    event.preventDefault()
    const next = value.trim()
    if (!next) return
    await queue(db, 'update_store', { name: next })
    onSaved(next)
    toast.success('Nom enregistré.')
  }

  return (
    <div className="space-y-5">
      <Panel title="Magasin">
        <form className="flex max-w-md items-end gap-2" onSubmit={(e) => void saveName(e)}>
          <TextField label="Nom de l’épicerie" required className="flex-1" value={value} maxLength={80} onChange={(e) => setValue(e.target.value)} />
          <Button type="submit" className="h-10" disabled={!value.trim() || value.trim() === name}>Enregistrer</Button>
        </form>
      </Panel>
      <Panel title="Alertes">
        <TextField label="Alerte d’expiration, en jours avant la date" type="number" min={0} max={365} className="max-w-xs" hint="Enregistré sur cet appareil." value={days}
          onChange={(e) => { setDays(e.target.value); if (e.target.value !== '') writeCache(EXPIRY_KEY, Number(e.target.value)) }} />
      </Panel>
      <Panel flush title={`Catégories (${categories.length})`}>
        {!categories.length ? <p className="px-4 py-6 text-center text-sm text-muted-foreground">Aucune catégorie.</p> : (
          <ul className="divide-y">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center gap-1 px-4 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                <Button variant="ghost" size="sm" onClick={() => void rename(c.id, c.name)}>Renommer</Button>
                <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger" onClick={() => void remove(c.id, c.name)}>Supprimer</Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
