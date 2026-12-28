import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import type { EpicerieDB } from '../../db/db'
import { isoDay } from '../../lib/date'
import { formatMoney, toInput } from '../../lib/money'

export const hour = (date: string) => new Date(date).toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' })

/** Factures du jour. La liste repart à zéro à minuit ; rien n'est effacé. */
export default function TodaySales({ db }: { db: EpicerieDB }) {
  const sales = useLiveQuery(() => db.sales.toArray(), [db]) ?? []
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const today = sales.filter((s) => isoDay(new Date(s.sold_at)) === isoDay(now)).sort((a, b) => b.sold_at.localeCompare(a.sold_at))

  return (
    <section className="space-y-2">
      <h2 className="flex justify-between font-semibold"><span>Ventes d’aujourd’hui ({today.length})</span><span>{formatMoney(today.reduce((n, s) => n + s.total, 0))}</span></h2>
      {today.map((s) => (
        <details key={s.id} className="rounded-2xl bg-white p-3 shadow-sm">
          <summary className="flex cursor-pointer justify-between gap-2"><span>{hour(s.sold_at)} · {s.payment_method}</span><b>{formatMoney(s.total)}</b></summary>
          <p className="text-xs text-slate-500">{s.invoice_number}</p>
          {s.sale_items.map((i) => <p key={i.id} className="flex justify-between text-sm"><span>{i.product_name} × {toInput(i.quantity)}</span><span>{formatMoney(Math.round(i.quantity * i.unit_price))}</span></p>)}
        </details>
      ))}
    </section>
  )
}
