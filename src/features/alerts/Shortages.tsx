import { useLiveQuery } from 'dexie-react-hooks'
import { Panel } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import type { EpicerieDB } from '../../db/db'
import { queue } from '../manage/actions'

export default function Shortages({ db }: { db: EpicerieDB }) {
  const rows = useLiveQuery(async () => {
    const list = await db.shortages.toArray()
    const products = await db.products.bulkGet(list.map((s) => s.product_id))
    return list.map((s, i) => ({ ...s, name: products[i]?.name ?? 'Produit' }))
  }, [db]) ?? []
  if (!rows.length) return null
  const resolve = (id: string) => db.transaction('rw', db.shortages, db.outbox, async () => {
    await db.shortages.delete(id)
    await queue(db, 'resolve_shortage', { id })
  })
  return (
    <Panel title={`Surventes à vérifier (${rows.length})`}>
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-2 py-2 text-sm">
            <span className="min-w-0 flex-1"><b className="block">{r.name}</b><span className="text-danger">Quantité manquante : {r.missing}</span> · {new Date(r.occurred_at).toLocaleString('fr')}</span>
            <Button size="sm" variant="outline" onClick={() => void resolve(r.id)}>Vérifié</Button>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
