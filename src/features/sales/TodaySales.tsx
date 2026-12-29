import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Panel } from '../../components/shop/kit'
import { Badge } from '../../components/ui/badge'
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
    <Panel flush title={`Ventes d’aujourd’hui (${today.length})`} action={<span className="num text-sm font-semibold">{formatMoney(today.reduce((n, s) => n + s.total, 0))}</span>}>
      {!today.length && <p className="px-4 py-6 text-center text-sm text-muted-foreground">Vos ventes du jour s’afficheront ici.</p>}
      <div className="max-h-96 divide-y overflow-y-auto">
        {today.map((s) => (
          <details key={s.id} className="group">
            <summary className="flex min-h-11 list-none items-center gap-3 px-4 py-2 text-sm hover:bg-muted/60 [&::-webkit-details-marker]:hidden">
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
              <span className="num text-muted-foreground">{hour(s.sold_at)}</span>
              <Badge variant={s.payment_method === 'Crédit' ? 'warning' : 'neutral'}>{s.payment_method}</Badge>
              <b className="num ml-auto font-medium">{formatMoney(s.total)}</b>
            </summary>
            <div className="space-y-1 bg-muted/40 py-3 pr-4 pl-11 text-sm">
              <p className="num text-xs text-muted-foreground">{s.invoice_number}</p>
              {s.sale_items.map((i) => <p key={i.id} className="flex justify-between gap-3"><span className="min-w-0">{i.product_name} × {toInput(i.quantity)}</span><span className="num shrink-0">{formatMoney(Math.round(i.quantity * i.unit_price))}</span></p>)}
              {s.discount > 0 && <p className="flex justify-between text-muted-foreground"><span>Remise</span><span className="num">−{formatMoney(s.discount)}</span></p>}
            </div>
          </details>
        ))}
      </div>
    </Panel>
  )
}
