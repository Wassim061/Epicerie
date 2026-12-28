import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { EpicerieDB } from '../../db/db'
<<<<<<< HEAD
import { formatMoney, parseMoney } from '../../lib/money'
=======
import { formatMoney, parseMoney, toInput } from '../../lib/money'
>>>>>>> origin/modifications-caisse
import { ContactsPage } from '../manage/ManagePages'
import { queue } from '../manage/actions'

export default function CreditPage({ db }: { db: EpicerieDB }) {
  const data = useLiveQuery(async () => ({
    customers: await db.customers.filter((c) => !c.deleted_at).toArray(),
    sales: await db.sales.filter((s) => s.payment_method === 'Crédit').toArray(),
    payments: await db.payments.toArray(),
  }), [db])
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [error, setError] = useState('')

  const debts = (data?.customers ?? []).map((c) => ({
    ...c,
    debt: data!.sales.filter((s) => s.customer_id === c.id).reduce((n, s) => n + s.total - s.paid, 0)
      - data!.payments.filter((p) => p.customer_id === c.id).reduce((n, p) => n + p.amount, 0),
<<<<<<< HEAD
  })).filter((c) => c.debt > 0).sort((a, b) => b.debt - a.debt)
=======
  })).map((c) => ({
    ...c,
    paid: data!.payments.filter((p) => p.customer_id === c.id).reduce((n, p) => n + p.amount, 0),
    history: [
      ...data!.sales.filter((s) => s.customer_id === c.id).map((s) => ({ id: s.id, at: s.sold_at, amount: s.total, items: s.sale_items })),
      ...data!.payments.filter((p) => p.customer_id === c.id).map((p) => ({ id: p.id, at: p.paid_at, amount: p.amount, items: null })),
    ].sort((a, b) => b.at.localeCompare(a.at)),
  })).filter((c) => c.history.length > 0).sort((a, b) => b.debt - a.debt)
>>>>>>> origin/modifications-caisse

  async function repay(customerId: string, debt: number) {
    const amount = parseMoney(amounts[customerId] ?? '')
    if (!amount || amount > debt) return setError('Montant invalide (au maximum la dette).')
    const row = { id: crypto.randomUUID(), customer_id: customerId, amount, paid_at: new Date().toISOString() }
    await db.transaction('rw', db.payments, db.outbox, async () => {
      await db.payments.add(row)
      await queue(db, 'customer_payment', { id: row.id, customer_id: customerId, amount, at: row.paid_at })
    })
    setAmounts({ ...amounts, [customerId]: '' })
    setError('')
  }

  return (
    <div className="space-y-3">
      <p className="rounded-2xl bg-slate-900 p-4 text-white">Total des dettes<br /><b className="text-2xl">{formatMoney(debts.reduce((n, c) => n + c.debt, 0))}</b></p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {debts.map((c) => (
        <div key={c.id} className="space-y-2 rounded-2xl bg-white p-3 shadow-sm">
          <p className="flex justify-between font-semibold"><span>{c.name}</span><span className="text-red-700">{formatMoney(c.debt)}</span></p>
<<<<<<< HEAD
          <div className="flex gap-2">
            <input aria-label={`Remboursement de ${c.name}`} inputMode="decimal" placeholder="Montant remboursé (DA)" className="min-h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-3" value={amounts[c.id] ?? ''} onChange={(e) => setAmounts({ ...amounts, [c.id]: e.target.value })} />
            <button type="button" className="rounded-xl bg-emerald-700 px-4 font-semibold text-white" onClick={() => void repay(c.id, c.debt)}>Encaisser</button>
          </div>
=======
          <details>
            <summary className="cursor-pointer text-emerald-800">Historique (déjà payé : {formatMoney(c.paid)})</summary>
            {c.history.map((h) => (
              <div key={h.id} className="border-t border-slate-200 py-2 text-sm">
                <p className="flex justify-between font-semibold">
                  <span>{new Date(h.at).toLocaleString('fr', { dateStyle: 'short', timeStyle: 'short' })} · {h.items ? 'Achat à crédit' : 'Paiement'}</span>
                  <span className={h.items ? 'text-red-700' : 'text-emerald-700'}>{h.items ? '+' : '−'} {formatMoney(h.amount)}</span>
                </p>
                {h.items?.map((i) => <p key={i.id}>{i.product_name} × {toInput(i.quantity)} : {formatMoney(Math.round(i.quantity * i.unit_price))}</p>)}
              </div>
            ))}
          </details>
          {c.debt > 0 && <div className="flex gap-2">
            <input aria-label={`Remboursement de ${c.name}`} inputMode="decimal" placeholder="Montant remboursé (DA)" className="min-h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-3" value={amounts[c.id] ?? ''} onChange={(e) => setAmounts({ ...amounts, [c.id]: e.target.value })} />
            <button type="button" className="rounded-xl bg-emerald-700 px-4 font-semibold text-white" onClick={() => void repay(c.id, c.debt)}>Encaisser</button>
          </div>}
>>>>>>> origin/modifications-caisse
        </div>
      ))}
      <h2 className="pt-3 font-semibold">Clients</h2>
      <ContactsPage db={db} kind="customers" />
    </div>
  )
}
