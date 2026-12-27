import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { EpicerieDB } from '../../db/db'
import { formatMoney } from '../../lib/money'
import { isoDay } from '../../lib/date'
import { subtotal } from '../sales/actions'

const box = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3'
const card = 'rounded-2xl bg-white p-4 shadow-sm'
const LOSSES = ['damaged', 'lost', 'expired']

export default function BilanPage({ db }: { db: EpicerieDB }) {
  const sales = useLiveQuery(() => db.sales.toArray(), [db]) ?? []
  const purchases = useLiveQuery(() => db.purchases.toArray(), [db]) ?? []
  const movements = useLiveQuery(() => db.movements.toArray(), [db]) ?? []
  const today = isoDay(new Date())
  const [from, setFrom] = useState(today.slice(0, 8) + '01')
  const [to, setTo] = useState(today)

  const inRange = (date: string) => {
    const day = isoDay(new Date(date))
    return day >= from && day <= to
  }
  const sold = sales.filter((s) => inRange(s.sold_at))
  const totalSales = sold.reduce((n, s) => n + s.total, 0)
  const soldCost = sold.flatMap((s) => s.sale_items).reduce((n, i) => n + subtotal(i.quantity, i.unit_cost), 0)
  const totalPurchases = purchases.filter((p) => inRange(p.purchased_at)).reduce((n, p) => n + p.total, 0)
  const totalLosses = movements
    .filter((m) => LOSSES.includes(m.type) && inRange(m.occurred_at))
    .reduce((n, m) => n + subtotal(-m.quantity, m.unit_cost ?? 0), 0)

  const rows = [
    ['Total des achats', totalPurchases],
    ['Total des ventes', totalSales],
    ['Total des pertes', totalLosses],
    ['Bénéfice (ventes − coût des produits vendus − pertes)', totalSales - soldCost - totalLosses],
  ] as const

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 text-sm font-medium">
        <label>Du<input type="date" className={box} value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>Au<input type="date" className={box} value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      {rows.map(([label, value]) => (
        <p key={label} className={card}>{label}<br /><b className="text-xl">{formatMoney(value)}</b></p>
      ))}
    </div>
  )
}
