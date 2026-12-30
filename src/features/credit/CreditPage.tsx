import NewCredit from './NewCredit'
import { useLiveQuery } from 'dexie-react-hooks'
import { BookUser } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { DefinitionList, EmptyState, Panel, RowsSkeleton, SearchInput, Segmented, SidePanel, Stat, StatBand, TextField } from '../../components/shop/kit'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import type { EpicerieDB } from '../../db/db'
import { formatMoney, parseMoney, toInput } from '../../lib/money'
import { queue } from '../manage/actions'
import { creditAccounts } from './accounts'
import Customers from './Customers'

const date = (at: string) => new Date(at).toLocaleString('fr', { dateStyle: 'short', timeStyle: 'short' })

export default function CreditPage({ db }: { db: EpicerieDB }) {
  const data = useLiveQuery(async () => ({
    customers: await db.customers.filter((c) => !c.deleted_at).toArray(),
    sales: await db.sales.filter((s) => s.payment_method === 'Crédit').toArray(),
    payments: await db.payments.toArray(),
  }), [db])
  const [tab, setTab] = useState<'due' | 'done' | 'customers'>('due')
  const [selected, setSelected] = useState('')
  const [search, setSearch] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')

  const accounts = data ? creditAccounts(data.customers, data.sales, data.payments) : []
  const list = accounts.filter((c) => (tab === 'due' ? c.debt > 0 : c.debt <= 0) && `${c.name} ${c.phone ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => b.debt - a.debt || a.name.localeCompare(b.name, 'fr'))
  const client = accounts.find((c) => c.id === selected)
  const owing = accounts.filter((c) => c.debt > 0).length
  const owed = accounts.reduce((n, c) => n + Math.max(c.debt, 0), 0)

  async function repay(event: FormEvent, customerId: string, debt: number) {
    event.preventDefault()
    const value = parseMoney(amount)
    if (!value || value > debt) return setError('Montant invalide (au maximum la dette).')
    const row = { id: crypto.randomUUID(), customer_id: customerId, amount: value, paid_at: new Date().toISOString() }
    await db.transaction('rw', db.payments, db.outbox, async () => {
      await db.payments.add(row)
      await queue(db, 'customer_payment', { id: row.id, customer_id: customerId, amount: value, at: row.paid_at })
    })
    setAmount('')
    setError('')
    toast.success(`${formatMoney(value)} encaissés.`)
  }

  return (
    <div className="space-y-5">
      <StatBand>
        <Stat label="Reste à encaisser" value={formatMoney(owed)} tone={owed ? 'warning' : 'neutral'} hint={owing ? `${owing} client${owing > 1 ? 's' : ''} avec une dette` : 'Aucune dette'} />
        <Stat label="Déjà remboursé" value={formatMoney(accounts.reduce((n, c) => n + c.paid, 0))} />
      </StatBand>
      <NewCredit db={db} />
      <Segmented label="Crédit" className="sm:w-fit" options={[['due', 'À encaisser'], ['done', 'Soldés'], ['customers', 'Clients']] as const} value={tab} onChange={(t) => { setTab(t); setSearch('') }} />

      {tab === 'customers' ? <Customers db={db} /> : (
        <>
          <SearchInput label="Rechercher un client" placeholder="Nom ou téléphone" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Panel flush>
            {!data ? <RowsSkeleton /> : !list.length ? <EmptyState icon={BookUser} title={search ? 'Aucun client ne correspond' : tab === 'due' ? 'Aucune dette à encaisser' : 'Aucun compte soldé'} {...(tab === 'due' && !search ? { description: 'Une vente payée à crédit apparaît ici, au nom du client.' } : {})} /> : (
              <Table>
                <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Client</TableHead><TableHead className="hidden md:table-cell">Dernière opération</TableHead><TableHead className="hidden text-right sm:table-cell">Pris à crédit</TableHead><TableHead className="hidden text-right sm:table-cell">Remboursé</TableHead><TableHead className="text-right">Reste</TableHead></TableRow></TableHeader>
                <TableBody>
                  {list.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="w-full max-w-0"><button type="button" className="block max-w-full truncate py-1 text-left font-medium underline-offset-4 hover:underline" onClick={() => { setSelected(c.id); setAmount(''); setError('') }}>{c.name}</button></TableCell>
                      <TableCell className="num hidden whitespace-nowrap text-muted-foreground md:table-cell">{date(c.history[0]?.at ?? '')}</TableCell>
                      <TableCell className="num hidden text-right whitespace-nowrap sm:table-cell">{formatMoney(c.bought)}</TableCell>
                      <TableCell className="num hidden text-right whitespace-nowrap sm:table-cell">{formatMoney(c.paid)}</TableCell>
                      <TableCell className="num text-right font-medium whitespace-nowrap">{c.debt > 0 ? formatMoney(c.debt) : <Badge variant="success">Soldé</Badge>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Panel>
        </>
      )}

      {client && (
        <SidePanel title={client.name} description={client.phone ?? 'Sans téléphone'} onClose={() => setSelected('')}>
          <div className="space-y-6">
            <DefinitionList rows={[['Total pris à crédit', formatMoney(client.bought)], ['Total remboursé', formatMoney(client.paid)], ['Reste à payer', formatMoney(client.debt)]]} />
            {client.debt > 0 && (
              <form noValidate className="space-y-2" onSubmit={(e) => void repay(e, client.id, client.debt)}>
                <TextField label="Montant remboursé" suffix="DA" inputMode="decimal" value={amount} error={error || undefined} onChange={(e) => setAmount(e.target.value)} />
                <div className="flex gap-2">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => setAmount(toInput(client.debt / 100))}>Toute la dette</Button>
                  <Button type="submit" className="flex-1">Encaisser</Button>
                </div>
              </form>
            )}
            <section>
              <h3 className="mb-2 text-sm font-semibold">Historique</h3>
              <ul className="divide-y rounded-lg border">
                {client.history.map((h) => (
                  <li key={h.id} className="px-3 py-2.5 text-sm">
                    <p className="flex justify-between gap-3 font-medium"><span>{h.items ? 'Crédit' : 'Remboursement'}</span><span className={`num ${h.items ? '' : 'text-success'}`}>{h.items ? '+' : '−'} {formatMoney(h.amount)}</span></p>
                    <p className="num text-[13px] text-muted-foreground">{date(h.at)}</p>
                    {h.items?.map((i) => <p key={i.id} className="text-[13px] text-muted-foreground">{i.product_name} × {toInput(i.quantity)}</p>)}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </SidePanel>
      )}
    </div>
  )
}
