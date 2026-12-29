import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Actions, Drawer, Row, field } from '../../components/ui/kit'
import type { Contact, EpicerieDB } from '../../db/db'
import { formatMoney } from '../../lib/money'
import { queue } from '../manage/actions'

const empty = { id: '', last: '', first: '', phone: '' }

export default function Customers({ db }: { db: EpicerieDB }) {
  const list = useLiveQuery(() => db.customers.filter((c) => !c.deleted_at).toArray(), [db]) ?? []
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<typeof empty | null>(null)

  async function save(event: FormEvent) {
    event.preventDefault()
    const name = `${form!.last.trim()} ${form!.first.trim()}`.trim()
    if (!name) return
    const row: Contact = { id: form!.id || crypto.randomUUID(), name, phone: form!.phone.trim() || null, deleted_at: null }
    await db.transaction('rw', db.customers, db.outbox, async () => {
      await db.customers.put(row)
      await queue(db, 'upsert_customer', { id: row.id, name, phone: row.phone })
    })
    setForm(null)
  }

  async function remove(id: string) {
    const debt = (await db.sales.filter((s) => s.customer_id === id && s.payment_method === 'Crédit').toArray()).reduce((n, s) => n + s.total - s.paid, 0)
      - (await db.payments.filter((p) => p.customer_id === id).toArray()).reduce((n, p) => n + p.amount, 0)
    if (debt > 0) return window.alert(`Impossible : ce client doit encore ${formatMoney(debt)}.`)
    if (!window.confirm('Supprimer ce client ?')) return
    await db.transaction('rw', db.customers, db.outbox, async () => {
      await db.customers.update(id, { deleted_at: new Date().toISOString() })
      await queue(db, 'delete_customer', { id })
    })
    setForm(null)
  }

  const shown = list.filter((c) => `${c.name} ${c.phone ?? ''}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  return (
    <div className="space-y-2">
      <button type="button" className="min-h-12 w-full rounded-xl bg-emerald-700 font-semibold text-white" onClick={() => setForm(empty)}>+ Ajouter un client</button>
      <input type="search" aria-label="Rechercher un client" placeholder="Nom ou téléphone" className={field} value={search} onChange={(e) => setSearch(e.target.value)} />
      {!shown.length && <p className="rounded-2xl bg-white p-6 text-center text-slate-500">Aucun client.</p>}
      {shown.map((c) => (
        <Row key={c.id} title={c.name} detail={c.phone ?? 'Sans téléphone'} onClick={() => {
          const [last, ...first] = c.name.split(' ')
          setForm({ id: c.id, last, first: first.join(' '), phone: c.phone ?? '' })
        }} />
      ))}
      {form && (
        <Drawer title={form.id ? 'Modifier le client' : 'Nouveau client'} onClose={() => setForm(null)}>
          <form className="space-y-3" onSubmit={(e) => void save(e)}>
            {([['last', 'Nom', 'text'], ['first', 'Prénom', 'text'], ['phone', 'Numéro de téléphone', 'tel']] as const).map(([key, label, type]) => (
              <label key={key} className="block text-sm font-semibold">{label}
                <input type={type} required={key === 'last'} className={field} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              </label>
            ))}
            <Actions onCancel={() => setForm(null)} label="Enregistrer" />
          </form>
          {form.id && <button type="button" className="min-h-12 w-full font-semibold text-red-700" onClick={() => void remove(form.id)}>Supprimer ce client</button>}
        </Drawer>
      )}
    </div>
  )
}
