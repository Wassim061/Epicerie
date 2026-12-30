import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { confirmAction } from '../../components/shop/confirm'
import { Notice, Panel, TextField } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import type { EpicerieDB, Expense } from '../../db/db'
import { formatMoney, parseMoney, toInput } from '../../lib/money'
import { deleteExpense, saveExpense } from './actions'

export default function ExpensesPage({ db }: { db: EpicerieDB }) {
  const list = useLiveQuery(async () => (await db.expenses.toArray()).filter((e) => !e.deleted_at).sort((a, b) => b.spent_on.localeCompare(a.spent_on)), [db]) ?? []
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [editing, setEditing] = useState<Expense | null>(null)
  const [error, setError] = useState('')
  const reset = () => { setAmount(''); setNote(''); setEditing(null); setError('') }

  async function submit(event: FormEvent) {
    event.preventDefault()
    try {
      await saveExpense(db, parseMoney(amount) ?? 0, note, editing)
      reset()
    } catch (e) { setError(e instanceof Error ? e.message : 'Enregistrement impossible.') }
  }

  return (
    <>
      <Panel title={editing ? 'Modifier la dépense' : 'Nouvelle dépense'}>
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <TextField label="Montant (DA)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <TextField label="Description (facultative)" value={note} onChange={(e) => setNote(e.target.value)} />
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="flex gap-2"><Button type="submit">Enregistrer</Button>{editing && <Button type="button" variant="ghost" onClick={reset}>Annuler</Button>}</div>
        </form>
      </Panel>
      <Panel title={`Dépenses · ${formatMoney(list.reduce((n, e) => n + e.amount, 0))}`}>
        {!list.length && <p className="text-sm text-muted-foreground">Aucune dépense.</p>}
        <ul className="divide-y">
          {list.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 flex-1"><b className="num block">{formatMoney(e.amount)}</b><span className="block text-xs break-words text-muted-foreground">{new Date(`${e.spent_on}T00:00`).toLocaleDateString('fr')} {e.note}</span></span>
              <Button size="sm" variant="outline" onClick={() => { setEditing(e); setAmount(toInput(e.amount / 100)); setNote(e.note ?? '') }}>Modifier</Button>
              <Button size="sm" variant="ghost" onClick={() => void confirmAction({ title: 'Supprimer la dépense ?', description: formatMoney(e.amount), action: 'Supprimer', destructive: true }).then((ok) => { if (ok) return deleteExpense(db, e.id) })}>Supprimer</Button>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  )
}
