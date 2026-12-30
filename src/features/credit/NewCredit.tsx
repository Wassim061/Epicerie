import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Field, SidePanel, TextField } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import type { EpicerieDB } from '../../db/db'
import { parseMoney } from '../../lib/money'
import { saveSale } from '../sales/actions'

export default function NewCredit({ db }: { db: EpicerieDB }) {
  const customers = useLiveQuery(() => db.customers.filter((c) => !c.deleted_at).toArray(), [db]) ?? []
  const [id, setId] = useState('') // identifiant de la vente : un double appui n'ajoute pas deux crédits
  const [customer, setCustomer] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    const price = parseMoney(amount)
    if (!customer || !price) return setError('Choisissez un client et saisissez un montant.')
    try {
      await saveSale(db, id, [{ product_id: '', quantity: 1, name: note.trim() || 'Crédit', price }], 0, 'Crédit', 0, customer)
      setId('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.')
    }
  }

  return (
    <>
      <Button size="lg" className="w-full sm:w-auto" onClick={() => { setId(crypto.randomUUID()); setCustomer(''); setAmount(''); setNote(''); setError('') }}>+ Ajouter un crédit</Button>
      {id && (
        <SidePanel title="Nouveau crédit" onClose={() => setId('')}>
          <form className="space-y-4" onSubmit={(e) => void save(e)}>
            <Field label="Client">
              {(ids) => <select {...ids} className="h-11 w-full rounded-md border border-input bg-card px-3" value={customer} onChange={(e) => setCustomer(e.target.value)}>
                <option value="">{customers.length ? 'Choisir un client' : 'Ajoutez d’abord un client'}</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>}
            </Field>
            <TextField label="Montant (DA)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <TextField label="Note (facultatif)" value={note} onChange={(e) => setNote(e.target.value)} />
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" size="lg" onClick={() => setId('')}>Annuler</Button>
              <Button type="submit" size="lg">Enregistrer</Button>
            </div>
          </form>
        </SidePanel>
      )}
    </>
  )
}
