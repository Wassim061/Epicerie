import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { confirmAction } from '../../components/shop/confirm'
import { EmptyState, Panel, SearchInput, SidePanel, TextField } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import type { Contact, EpicerieDB } from '../../db/db'
import { formatMoney } from '../../lib/money'
import { queue } from '../manage/actions'

const empty = { id: '', last: '', first: '', phone: '' }

export default function Customers({ db }: { db: EpicerieDB }) {
  const list = useLiveQuery(() => db.customers.filter((c) => !c.deleted_at).toArray(), [db]) ?? []
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [form, setForm] = useState<typeof empty | null>(null)

  async function save(event: FormEvent) {
    event.preventDefault()
    const name = `${form!.last.trim()} ${form!.first.trim()}`.trim()
    if (!form!.last.trim()) return setError('Le nom est obligatoire.')
    const row: Contact = { id: form!.id || crypto.randomUUID(), name, phone: form!.phone.trim() || null, deleted_at: null }
    await db.transaction('rw', db.customers, db.outbox, async () => {
      await db.customers.put(row)
      await queue(db, 'upsert_customer', { id: row.id, name, phone: row.phone })
    })
    setForm(null)
    toast.success('Client enregistré.')
  }

  async function remove(id: string) {
    const debt = (await db.sales.filter((s) => s.customer_id === id && s.payment_method === 'Crédit').toArray()).reduce((n, s) => n + s.total - s.paid, 0)
      - (await db.payments.filter((p) => p.customer_id === id).toArray()).reduce((n, p) => n + p.amount, 0)
    if (debt > 0) return void toast.error(`Suppression impossible : ce client doit encore ${formatMoney(debt)}.`)
    if (!(await confirmAction({ title: 'Supprimer ce client ?', description: 'Ses anciennes ventes restent dans le bilan.', action: 'Supprimer', destructive: true }))) return
    await db.transaction('rw', db.customers, db.outbox, async () => {
      await db.customers.update(id, { deleted_at: new Date().toISOString() })
      await queue(db, 'delete_customer', { id })
    })
    setForm(null)
    toast.success('Client supprimé.')
  }

  const shown = list.filter((c) => `${c.name} ${c.phone ?? ''}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const open = (value: typeof empty) => { setError(''); setForm(value) }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <SearchInput label="Rechercher un client" className="basis-56" placeholder="Nom ou téléphone" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button className="h-10 w-full sm:w-auto" onClick={() => open(empty)}><Plus />Ajouter un client</Button>
      </div>
      <Panel flush>
        {!shown.length ? <EmptyState icon={Users} title={search ? 'Aucun client ne correspond' : 'Aucun client'} {...(search ? {} : { description: 'Ajoutez un client pour pouvoir vendre à crédit.' })} /> : (
          <Table>
            <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Client</TableHead><TableHead className="text-right">Téléphone</TableHead></TableRow></TableHeader>
            <TableBody>
              {shown.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="w-full max-w-0"><button type="button" className="block max-w-full truncate py-1 text-left font-medium underline-offset-4 hover:underline" onClick={() => {
                    const [last = '', ...first] = c.name.split(' ')
                    open({ id: c.id, last, first: first.join(' '), phone: c.phone ?? '' })
                  }}>{c.name}</button></TableCell>
                  <TableCell className="num text-right whitespace-nowrap text-muted-foreground">{c.phone ?? 'Sans téléphone'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
      {form && (
        <SidePanel title={form.id ? 'Modifier le client' : 'Nouveau client'} onClose={() => setForm(null)}
          footer={<><Button variant="outline" onClick={() => setForm(null)}>Annuler</Button><Button type="submit" form="customer-form">Enregistrer</Button></>}>
          <form id="customer-form" noValidate className="space-y-4" onSubmit={(e) => void save(e)}>
            <TextField label="Nom" required autoComplete="off" value={form.last} error={error || undefined} onChange={(e) => { setForm({ ...form, last: e.target.value }); setError('') }} />
            <TextField label="Prénom" autoComplete="off" value={form.first} onChange={(e) => setForm({ ...form, first: e.target.value })} />
            <TextField label="Numéro de téléphone" type="tel" autoComplete="off" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            {form.id && <Button type="button" variant="ghost" className="w-full text-danger hover:bg-danger-soft hover:text-danger" onClick={() => void remove(form.id)}><Trash2 />Supprimer ce client</Button>}
          </form>
        </SidePanel>
      )}
    </div>
  )
}
