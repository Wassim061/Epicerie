import { DIVERS } from '../../db/db'
import { Actions, Drawer, Kpi, StockBadge, Tabs, field } from '../../components/ui/kit'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { Contact, EpicerieDB } from '../../db/db'
import { formatMoney, parseMoney, parseQuantity, toInput } from '../../lib/money'
import { moveStock, queue } from './actions'

const box = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-3'
const card = 'rounded-2xl bg-white p-4 text-sm shadow-sm'
const main = 'w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white'
const TYPES: Record<string, string> = { initial: 'Stock initial', purchase: 'Entrée', sale: 'Vente', damaged: 'Abîmé', lost: 'Perdu', expired: 'Périmé', adjustment: 'Correction' }

export function StockPage({ db }: { db: EpicerieDB }) {
  const products = useLiveQuery(() => db.products.filter((p) => !p.deleted_at && p.name !== DIVERS).toArray(), [db]) ?? []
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

  const [view, setView] = useState<'overview' | 'moves'>('overview')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState(false)

  const list = products
    .filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()) || (p.barcode ?? '').includes(search.trim()))
    .filter((p) => status === 'all' || (status === 'out' ? p.quantity <= 0 : p.quantity > 0 && p.quantity <= p.min_stock))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const pages = Math.max(1, Math.ceil(list.length / 20))
  const current = Math.min(page, pages - 1)

  function adjust(product: string) {
    setF({ ...f, product, quantity: '', cost: '', reason: '' })
    setMessage('')
    setOpen(true)
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Kpi label="Valeur du stock" value={formatMoney(products.reduce((n, p) => n + Math.round(Math.max(p.quantity, 0) * p.purchase_price), 0))} />
        <Kpi label="Stock faible" value={products.filter((p) => p.quantity > 0 && p.quantity <= p.min_stock).length} />
        <Kpi label="Ruptures" value={products.filter((p) => p.quantity <= 0).length} />
      </div>
      <button type="button" className={main} onClick={() => adjust('')}>+ Nouveau mouvement</button>
      <Tabs tabs={[['overview', 'Vue globale'], ['moves', 'Mouvements']]} value={view} onChange={setView} />

      {view === 'overview' ? (
        <>
          <input type="search" aria-label="Rechercher" placeholder="Nom ou code-barres" className={field} value={search} onChange={(e) => { setSearch(e.target.value); setPage(0) }} />
          <select aria-label="Statut" className={field} value={status} onChange={(e) => { setStatus(e.target.value); setPage(0) }}>
            <option value="all">Tous les statuts</option><option value="low">Stock faible</option><option value="out">Rupture</option>
          </select>
          {!list.length ? <p className={card}>Aucun produit ne correspond. Modifiez la recherche ou ajoutez un produit dans Produits.</p> : (
            <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500">
                  <tr><th className="p-3 text-left">Produit</th><th className="p-3 text-right">Quantité</th><th className="p-3 text-left">Statut</th><th className="p-3"><span className="sr-only">Actions</span></th></tr>
                </thead>
                <tbody>
                  {list.slice(current * 20, current * 20 + 20).map((p) => (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="p-3 font-medium">{p.name}</td>
                      <td className="p-3 text-right tabular-nums">{toInput(p.quantity)}</td>
                      <td className="p-3"><StockBadge quantity={p.quantity} min={p.min_stock} /></td>
                      <td className="p-2 text-right"><button type="button" className="min-h-11 font-semibold text-emerald-800" onClick={() => adjust(p.id)}>Ajuster</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-between text-sm">
              <button type="button" className="min-h-11 px-3 disabled:opacity-40" disabled={!current} onClick={() => setPage(current - 1)}>← Précédent</button>
              <span>Page {current + 1} / {pages}</span>
              <button type="button" className="min-h-11 px-3 disabled:opacity-40" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Suivant →</button>
            </div>
          )}
        </>
      ) : (
        <>
          {!moves.length && <p className={card}>Aucun mouvement pour le moment.</p>}
          {moves.map((m) => (
            <div key={m.id} className={`${card} flex justify-between gap-3`}>
              <span><b>{products.find((p) => p.id === m.product_id)?.name ?? 'Produit supprimé'}</b><small className="block text-slate-500">{TYPES[m.type]} · {new Date(m.occurred_at).toLocaleString('fr-FR')} {m.reason}</small></span>
              <b className={`tabular-nums ${m.quantity > 0 ? 'text-emerald-800' : 'text-red-700'}`}>{m.quantity > 0 && '+'}{toInput(m.quantity)}</b>
            </div>
          ))}
        </>
      )}

      {open && (
        <Drawer title="Mouvement de stock" onClose={() => setOpen(false)}>
          <label className="block text-sm font-semibold">Produit
            <select className={field} value={f.product} onChange={set('product')}>
              <option value="">Choisir un produit</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} (stock {toInput(p.quantity)})</option>)}
            </select>
          </label>
          <p className="text-sm font-semibold">Type de mouvement</p>
          <div className="grid grid-cols-2 gap-2">
            {([['purchase', 'Entrée'], ['adjustment', 'Correction (+/−)'], ['damaged', 'Abîmé'], ['lost', 'Perdu'], ['expired', 'Périmé']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={f.type === id} onClick={() => setF({ ...f, type: id })}
                className={`min-h-12 rounded-xl border font-semibold ${f.type === id ? 'border-emerald-700 bg-emerald-100 text-emerald-900' : 'border-slate-300 bg-white'}`}>{label}</button>
            ))}
          </div>
          <input aria-label="Quantité" placeholder="Quantité" className={field} value={f.quantity} onChange={set('quantity')} />
          {f.type === 'purchase' ? (
            <>
              <input aria-label="Coût unitaire" placeholder="Coût unitaire (DA), facultatif" inputMode="decimal" className={field} value={f.cost} onChange={set('cost')} />
              <select aria-label="Fournisseur" className={field} value={f.supplier} onChange={set('supplier')}>
                <option value="">Sans fournisseur</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </>
          ) : <input aria-label="Motif" placeholder="Motif" className={field} value={f.reason} onChange={set('reason')} />}
          <Actions onCancel={() => setOpen(false)} label="Enregistrer" onSave={() => void submit()} />
          <p role="status">{message}</p>
        </Drawer>
      )}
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
  return (
    <section className={`${card} space-y-2`}>
      <input aria-label="Nom de l’épicerie" className={box} value={value} maxLength={80} onChange={(e) => setValue(e.target.value)} />
      <button type="button" className={main} onClick={() => { if (value.trim()) void queue(db, 'update_store', { name: value.trim() }).then(() => onSaved(value.trim())) }}>Enregistrer le nom</button>
    </section>
  )
}
