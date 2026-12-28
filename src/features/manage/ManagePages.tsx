import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { Contact, EpicerieDB } from '../../db/db'
import { formatMoney, parseMoney, parseQuantity, toInput } from '../../lib/money'
import { moveStock, queue } from './actions'
import { addCategory } from '../products/actions'

const box = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-3'
const card = 'rounded-2xl bg-white p-4 text-sm shadow-sm'
const main = 'w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white'
const TYPES: Record<string, string> = { initial: 'Stock initial', purchase: 'Entrée', sale: 'Vente', damaged: 'Abîmé', lost: 'Perdu', expired: 'Périmé', adjustment: 'Correction' }

export function StockPage({ db }: { db: EpicerieDB }) {
  const products = useLiveQuery(() => db.products.filter((p) => !p.deleted_at).toArray(), [db]) ?? []
  const suppliers = useLiveQuery(() => db.suppliers.filter((s) => !s.deleted_at).toArray(), [db]) ?? []
  const moves = useLiveQuery(() => db.movements.orderBy('occurred_at').reverse().limit(100).toArray(), [db]) ?? []
  const [f, setF] = useState({ product: '', type: 'purchase', quantity: '', cost: '', supplier: '', reason: '' })
  const [message, setMessage] = useState('')
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [key]: e.target.value })

  async function submit() {
    const negative = f.type === 'adjustment' && f.quantity.trim().startsWith('-')
    const quantity = parseQuantity(f.quantity.trim().replace(/^-/, ''))
    const cost = f.cost ? parseMoney(f.cost) : null
    if (!f.product || !quantity || (f.cost && cost === null)) return setMessage('Vérifiez le produit, la quantité et le coût.')
    try {
      await moveStock(db, f.product, f.type, negative ? -quantity : quantity, cost, f.supplier || null, f.reason)
      setF({ ...f, quantity: '', cost: '', reason: '' })
      setMessage('Mouvement enregistré.')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Erreur.')
    }
  }

  return (
    <div className="space-y-2">
      <p className={card}>Valeur du stock : <b>{formatMoney(products.reduce((n, p) => n + Math.round(Math.max(p.quantity, 0) * p.purchase_price), 0))}</b></p>
      <select aria-label="Produit" className={box} value={f.product} onChange={set('product')}>
        <option value="">Choisir un produit</option>
        {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({toInput(p.quantity)}, mini {toInput(p.min_stock)})</option>)}
      </select>
      <select aria-label="Type" className={box} value={f.type} onChange={set('type')}>
        <option value="purchase">Entrée de marchandises</option><option value="damaged">Sortie : abîmé</option><option value="lost">Sortie : perdu</option><option value="expired">Sortie : périmé</option><option value="adjustment">Correction (+ ou -)</option>
      </select>
      <input aria-label="Quantité" placeholder="Quantité" className={box} value={f.quantity} onChange={set('quantity')} />
      {f.type === 'purchase' ? (
        <>
          <input aria-label="Coût unitaire" placeholder="Coût unitaire (DA), facultatif" inputMode="decimal" className={box} value={f.cost} onChange={set('cost')} />
          <select aria-label="Fournisseur" className={box} value={f.supplier} onChange={set('supplier')}>
            <option value="">Sans fournisseur</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </>
      ) : <input aria-label="Motif" placeholder="Motif" className={box} value={f.reason} onChange={set('reason')} />}
      <button type="button" className={main} onClick={() => void submit()}>Enregistrer</button>
      <p role="status">{message}</p>
      {moves.map((m) => (
        <p key={m.id} className={card}>{products.find((p) => p.id === m.product_id)?.name ?? 'Produit supprimé'} : {m.quantity > 0 && '+'}{toInput(m.quantity)}<br />{TYPES[m.type]} · {new Date(m.occurred_at).toLocaleString('fr-FR')} {m.reason}</p>
      ))}
    </div>
  )
}

export function ContactsPage({ db, kind }: { db: EpicerieDB; kind: 'customers' | 'suppliers' }) {
  const one = kind === 'customers' ? 'customer' : 'supplier'
  const list = useLiveQuery(() => db[kind].filter((c) => !c.deleted_at).toArray(), [db, kind]) ?? []
  const sales = useLiveQuery(() => db.sales.toArray(), [db]) ?? []
  const purchases = useLiveQuery(() => db.purchases.toArray(), [db]) ?? []
  const products = useLiveQuery(() => db.products.toArray(), [db]) ?? []
  const [search, setSearch] = useState('')
  const [edit, setEdit] = useState<{ id: string; name: string; phone: string }>({ id: '', name: '', phone: '' })

  async function remove(c: Contact) {
    if (kind === 'customers') {
      const credit = sales.filter((s) => s.customer_id === c.id && s.payment_method === 'Crédit').reduce((n, s) => n + s.total - s.paid, 0)
      const repaid = (await db.payments.toArray()).filter((p) => p.customer_id === c.id).reduce((n, p) => n + p.amount, 0)
      if (credit > repaid) return window.alert(`Impossible : ${c.name} doit encore ${formatMoney(credit - repaid)}.`)
    }
    if (!window.confirm(`Supprimer ${c.name} ?`)) return
    await db.transaction('rw', db[kind], db.outbox, async () => {
      await db[kind].update(c.id, { deleted_at: new Date().toISOString() })
      await queue(db, `delete_${one}`, { id: c.id })
    })
    if (edit.id === c.id) setEdit({ id: '', name: '', phone: '' })
  }

  async function save() {
    if (!edit.name.trim()) return
    const row: Contact = { id: edit.id || crypto.randomUUID(), name: edit.name.trim(), phone: edit.phone.trim() || null, deleted_at: null }
    await db.transaction('rw', db[kind], db.outbox, async () => {
      await db[kind].put(row)
      await queue(db, `upsert_${one}`, { id: row.id, name: row.name, phone: row.phone })
    })
    setEdit({ id: '', name: '', phone: '' })
  }

  const history = kind === 'customers'
    ? sales.filter((s) => s.customer_id === edit.id).map((s) => `${new Date(s.sold_at).toLocaleDateString('fr-FR')} · ${s.invoice_number} · ${formatMoney(s.total)}`)
    : purchases.filter((p) => p.supplier_id === edit.id).map((p) => `${new Date(p.purchased_at).toLocaleDateString('fr-FR')} · ${p.purchase_items.map((i) => `${products.find((x) => x.id === i.product_id)?.name} × ${toInput(i.quantity)}`).join(', ')} · ${formatMoney(p.total)}`)

  return (
    <div className="space-y-2">
      <input aria-label="Nom" placeholder="Nom" className={box} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
      <input aria-label="Téléphone" placeholder="Téléphone" type="tel" className={box} value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
      <button type="button" className={main} onClick={() => void save()}>{edit.id ? 'Enregistrer' : 'Ajouter'}</button>
      {edit.id && (
        <div className={card}>
          <b>Historique</b>
          {history.length ? history.map((h) => <p key={h}>{h}</p>) : <p>Aucun.</p>}
          <button type="button" className="py-2 underline" onClick={() => setEdit({ id: '', name: '', phone: '' })}>Fermer</button>
        </div>
      )}
      <input type="search" aria-label="Rechercher" placeholder="Rechercher" className={box} value={search} onChange={(e) => setSearch(e.target.value)} />
      {list.filter((c) => `${c.name} ${c.phone ?? ''}`.toLowerCase().includes(search.toLowerCase())).map((c) => (
        <div key={c.id} className={`${card} flex items-center justify-between gap-3`}>
          <span>{c.name} {c.phone}</span>
          <span className="flex gap-3">
            <button type="button" className="underline" onClick={() => setEdit({ id: c.id, name: c.name, phone: c.phone ?? '' })}>Modifier</button>
            <button type="button" className="text-red-700 underline" onClick={() => void remove(c)}>Supprimer</button>
          </span>
        </div>
      ))}
    </div>
  )
}

export function StoreSettings({ db, name, onSaved }: { db: EpicerieDB; name: string; onSaved: (name: string) => void }) {
  const [value, setValue] = useState(name)
  const [category, setCategory] = useState('')
  const categories = useLiveQuery(() => db.categories.filter((c) => !c.deleted_at).toArray(), [db]) ?? []
  return (
    <section className={`${card} space-y-2`}>
      <input aria-label="Nom de l’épicerie" className={box} value={value} maxLength={80} onChange={(e) => setValue(e.target.value)} />
      <button type="button" className={main} onClick={() => { if (value.trim()) void queue(db, 'update_store', { name: value.trim() }).then(() => onSaved(value.trim())) }}>Enregistrer le nom</button>
      <h2 className="font-semibold">Catégories</h2>
      <div className="flex gap-2">
        <input aria-label="Nouvelle catégorie" placeholder="Nouvelle catégorie" maxLength={80} className={box} value={category} onChange={(e) => setCategory(e.target.value)} />
        <button type="button" className="rounded-xl bg-emerald-700 px-4 text-white" onClick={() => { if (category.trim()) void addCategory(db, category).then(() => setCategory('')) }}>Ajouter</button>
      </div>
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
