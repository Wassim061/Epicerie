import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { EpicerieDB } from '../../db/db'
import { writeCache } from '../../lib/localCache'
import { EXPIRY_KEY, expiryDays } from '../alerts/useAlerts'
import { queue } from '../manage/actions'

const box = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-3'
const main = 'w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white'

export default function StoreSettings({ db, name, onSaved }: { db: EpicerieDB; name: string; onSaved: (name: string) => void }) {
  const [value, setValue] = useState(name)
  const [days, setDays] = useState(String(expiryDays()))
  const categories = useLiveQuery(() => db.categories.filter((c) => !c.deleted_at).toArray(), [db]) ?? []
  return (
    <section className="space-y-2 rounded-2xl bg-white p-4 text-sm shadow-sm">
      <input aria-label="Nom de l’épicerie" className={box} value={value} maxLength={80} onChange={(e) => setValue(e.target.value)} />
      <button type="button" className={main} onClick={() => { if (value.trim()) void queue(db, 'update_store', { name: value.trim() }).then(() => onSaved(value.trim())) }}>Enregistrer le nom</button>
      <label className="block font-medium">Alerte d’expiration (jours avant)
        <input type="number" min={0} max={365} className={box} value={days}
          onChange={(e) => { setDays(e.target.value); if (e.target.value !== '') writeCache(EXPIRY_KEY, Number(e.target.value)) }} />
      </label>
      <h2 className="font-semibold">Catégories</h2>
      {categories.map((c) => (
        <p key={c.id} className="flex justify-between gap-3">
          <span>{c.name}</span>
          <span className="flex gap-3">
            <button type="button" className="underline" onClick={() => {
              const next = window.prompt('Nouveau nom', c.name)?.trim()
              if (next) void db.transaction('rw', db.categories, db.outbox, async () => { await db.categories.update(c.id, { name: next }); await queue(db, 'upsert_category', { id: c.id, name: next }) })
            }}>Renommer</button>
            <button type="button" className="text-red-700 underline" onClick={() => {
              if (window.confirm(`Supprimer ${c.name} ?`)) void db.transaction('rw', db.categories, db.products, db.outbox, async () => {
                await db.categories.delete(c.id)
                await db.products.filter((p) => p.category_id === c.id).modify({ category_id: null })
                await queue(db, 'delete_category', { id: c.id })
              })
            }}>Supprimer</button>
          </span>
        </p>
      ))}
    </section>
  )
}
