import { useState } from 'react'
import type { EpicerieDB } from '../../db/db'
import { toInput } from '../../lib/money'
import { declareLoss } from '../stock/actions'
import { useAlerts } from './useAlerts'

const card = 'rounded-2xl bg-white p-4 text-sm shadow-sm'

export default function AlertsPage({ db }: { db: EpicerieDB }) {
  const { lowStock, expiring, limit } = useAlerts(db)
  const [error, setError] = useState('')

  return (
    <div className="space-y-2">
      <h2 className="font-semibold">Stock sous le seuil</h2>
      {lowStock.length === 0 && <p className={card}>Aucun.</p>}
      {lowStock.map((p) => (
        <p key={p.id} className={card}><b>{p.name}</b><br />Stock : {toInput(p.quantity)} (seuil {toInput(p.min_stock)})</p>
      ))}

      <h2 className="pt-3 font-semibold">Expiration dans {limit} jours ou moins</h2>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {expiring.length === 0 && <p className={card}>Aucun.</p>}
      {expiring.map(({ lot, product, quantity, days }) => (
        <div key={lot.id} className={card}>
          <b>{product.name}</b> × {toInput(quantity)}<br />
          <span className={days < 0 ? 'text-red-700' : 'text-amber-700'}>
            {days < 0 ? 'Périmé' : days === 0 ? 'Expire aujourd’hui' : `Expire dans ${days} jour(s)`} ({lot.expiry_date})
          </span>
          <button
            type="button"
            className="mt-2 block text-red-700 underline"
            onClick={() => {
              if (window.confirm(`Retirer ${toInput(quantity)} × ${product.name} et compter en perte ?`))
                void declareLoss(db, product.id, 'expired', quantity, lot.id).catch((e: Error) => setError(e.message))
            }}
          >
            Retirer (perte)
          </button>
        </div>
      ))}
    </div>
  )
}
