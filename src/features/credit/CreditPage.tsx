import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Drawer, Kpi, Row, Tabs, field } from '../../components/ui/kit'
import type { EpicerieDB } from '../../db/db'
import { formatMoney, parseMoney, toInput } from '../../lib/money'
import Customers from './Customers'
import { queue } from '../manage/actions'

const date = (at: string) => new Date(at).toLocaleString('fr', { dateStyle: 'short', timeStyle: 'short' })
const sum = <T,>(rows: T[], value: (r: T) => number) => rows.reduce((n, r) => n + value(r), 0)

export default function CreditPage({ db }: { db: EpicerieDB }) {
  const data = useLiveQuery(async () => ({
    customers: await db.customers.filter((c) => !c.deleted_at).toArray(),
    sales: await db.sales.filter((s) => s.payment_method === 'Crédit').toArray(),
    payments: await db.payments.toArray(),
  }), [db])
  const [tab, setTab] = useState<'due' | 'done' | 'customers'>('due')
  const [selected, setSelected] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')

  const accounts = (data?.customers ?? []).map((c) => {
    const sales = data!.sales.filter((s) => s.customer_id === c.id)
    const payments = data!.payments.filter((p) => p.customer_id === c.id)
    const bought = sum(sales, (s) => s.total - s.paid)
    const paid = sum(payments, (p) => p.amount)
    const history = [
      ...sales.map((s) => ({ id: s.id, at: s.sold_at, amount: s.total - s.paid, items: s.sale_items })),
      ...payments.map((p) => ({ id: p.id, at: p.paid_at, amount: p.amount, items: null })),
    ].sort((a, b) => b.at.localeCompare(a.at))
    return { ...c, bought, paid, debt: bought - paid, history }
  }).filter((c) => c.history.length)
  const list = accounts.filter((c) => (tab === 'due' ? c.debt > 0 : c.debt <= 0)).sort((a, b) => b.debt - a.debt || a.name.localeCompare(b.name, 'fr'))
  const client = accounts.find((c) => c.id === selected)

  async function repay(customerId: string, debt: number) {
    const value = parseMoney(amount)
    if (!value || value > debt) return setError('Montant invalide (au maximum la dette).')
    const row = { id: crypto.randomUUID(), customer_id: customerId, amount: value, paid_at: new Date().toISOString() }
    await db.transaction('rw', db.payments, db.outbox, async () => {
      await db.payments.add(row)
      await queue(db, 'customer_payment', { id: row.id, customer_id: customerId, amount: value, at: row.paid_at })
    })
    setAmount('')
    setError('')
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Kpi label="Reste à encaisser" value={formatMoney(sum(accounts, (c) => Math.max(c.debt, 0)))} />
        <Kpi label="Déjà remboursé" value={formatMoney(sum(accounts, (c) => c.paid))} />
      </div>
      <Tabs tabs={[['due', 'À encaisser'], ['done', 'Soldés'], ['customers', 'Clients']]} value={tab} onChange={setTab} />

      {tab === 'customers' ? <Customers db={db} /> : !list.length ? (
        <p className="rounded-2xl bg-white p-6 text-center text-slate-500">{tab === 'due' ? 'Aucune dette à encaisser.' : 'Aucun compte soldé.'}</p>
      ) : (
        <div className="space-y-2">
          {list.map((c) => (
            <Row key={c.id} title={c.name} onClick={() => { setSelected(c.id); setAmount(''); setError('') }}
              detail={<>{tab === 'due' ? <span className="font-bold text-red-700">Reste {formatMoney(c.debt)}</span> : <span className="font-bold text-emerald-800">✓ Soldé · {formatMoney(c.paid)} remboursés</span>}<span className="block">Dernière opération : {date(c.history[0].at)}</span></>} />
          ))}
        </div>
      )}

      {client && (
        <Drawer title={client.name} onClose={() => setSelected('')}>
          <dl className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
            {([['Total pris à crédit', client.bought], ['Total remboursé', client.paid], ['Reste à payer', client.debt]] as const).map(([label, value]) => (
              <div key={label} className="flex justify-between py-3"><dt className="text-slate-500">{label}</dt><dd className="font-bold">{formatMoney(value)}</dd></div>
            ))}
          </dl>
          <h3 className="pt-2 font-semibold">Historique</h3>
          {client.debt > 0 && (
            <div className="flex gap-2">
              <input aria-label="Montant remboursé" inputMode="decimal" placeholder="Montant (DA)" className={field} value={amount} onChange={(e) => setAmount(e.target.value)} />
              <button type="button" className="rounded-xl bg-emerald-700 px-4 font-semibold text-white" onClick={() => void repay(client.id, client.debt)}>Encaisser</button>
            </div>
          )}
          {error && <p role="alert" className="text-red-700">{error}</p>}
          {client.history.map((h) => (
            <div key={h.id} className="rounded-xl bg-white p-3 text-sm">
              <p className="flex justify-between font-semibold">
                <span>{date(h.at)} · {h.items ? 'Crédit' : 'Remboursement'}</span>
                <span className={h.items ? 'text-red-700' : 'text-emerald-800'}>{h.items ? '+' : '−'} {formatMoney(h.amount)}</span>
              </p>
              {h.items?.map((i) => <p key={i.id}>{i.product_name} × {toInput(i.quantity)}</p>)}
            </div>
          ))}
        </Drawer>
      )}
    </div>
  )
}
