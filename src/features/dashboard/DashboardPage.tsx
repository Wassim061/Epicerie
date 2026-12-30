import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, BookUser, CircleCheck, PackagePlus, ReceiptText, ShoppingCart, Truck } from 'lucide-react'
import type { Go } from '../../app/navigation'
import BarChart from '../../components/shop/BarChart'
import { EmptyState, Panel, RowsSkeleton, Stat, StatBand, StockBadge } from '../../components/shop/kit'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import type { EpicerieDB } from '../../db/db'
import { isoDay } from '../../lib/date'
import { formatMoney, toInput } from '../../lib/money'
import type { useAlerts } from '../alerts/useAlerts'
import { expiryLabel } from '../alerts/useAlerts'
import { creditAccounts } from '../credit/accounts'
import { hour } from '../sales/TodaySales'
import { addDays, salesBars, summarize } from '../stats/summary'

export default function DashboardPage({ db, go, alerts }: { db: EpicerieDB; go: Go; alerts: ReturnType<typeof useAlerts> }) {
  const data = useLiveQuery(async () => ({
    sales: await db.sales.toArray(), purchases: await db.purchases.toArray(), movements: await db.movements.toArray(),
    customers: await db.customers.filter((c) => !c.deleted_at).toArray(), payments: await db.payments.toArray(), expenses: await db.expenses.toArray(),
  }), [db])
  if (!data) return <Panel flush><RowsSkeleton rows={8} /></Panel>

  const today = isoDay(new Date())
  const yesterday = addDays(today, -1)
  const now = summarize(data.sales, data.purchases, data.movements, today, today, data.expenses)
  const before = summarize(data.sales, data.purchases, data.movements, yesterday, yesterday, data.expenses)
  const debts = creditAccounts(data.customers, data.sales, data.payments).filter((c) => c.debt > 0)
  const bars = salesBars(data.sales, addDays(today, -13), today)
  const recent = [...data.sales].sort((a, b) => b.sold_at.localeCompare(a.sold_at)).slice(0, 6)
  const alertRows = [
    ...alerts.expiring.map((e) => ({ id: e.lot.id, name: e.product.name, detail: expiryLabel(e.days), badge: <Badge variant={e.days < 0 ? 'danger' : 'warning'}>{e.days < 0 ? 'Périmé' : 'Expiration'}</Badge> })),
    ...alerts.lowStock.map((p) => ({ id: p.id, name: p.name, detail: `Stock ${toInput(p.quantity)}, seuil ${toInput(p.min_stock)}`, badge: <StockBadge quantity={p.quantity} min={p.min_stock} /> })),
  ]

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 max-[380px]:[&_button]:px-1 max-[380px]:[&_svg]:hidden sm:flex sm:flex-wrap">
        <Button onClick={() => go('sale')}><ShoppingCart />Nouvelle vente</Button>
        <Button variant="outline" onClick={() => go('purchase')}><Truck />Saisir un achat</Button>
        <Button variant="outline" onClick={() => go('products', 'new')}><PackagePlus />Ajouter un produit</Button>
        <Button variant="outline" onClick={() => go('customers')}><BookUser />Encaisser un crédit</Button>
      </div>

      <StatBand>
        <Stat label="Ventes du jour" value={formatMoney(now.revenue)} hint={`Hier : ${formatMoney(before.revenue)}`} />
        <Stat label="Bénéfice du jour" value={formatMoney(now.profit)} tone={now.profit < 0 ? 'danger' : 'neutral'} hint={`Hier : ${formatMoney(before.profit)}`} />
        <Stat label="Tickets du jour" value={now.sold.length} hint={now.sold.length ? `Panier moyen : ${formatMoney(Math.round(now.revenue / now.sold.length))}` : 'Aucune vente pour l’instant'} />
        <Stat label="Crédit à encaisser" value={formatMoney(debts.reduce((n, c) => n + c.debt, 0))} hint={debts.length ? `${debts.length} client${debts.length > 1 ? 's' : ''}` : 'Aucune dette'} />
      </StatBand>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Ventes des 14 derniers jours" action={<Button variant="ghost" size="sm" onClick={() => go('stats')}>Voir le bilan<ArrowRight /></Button>}>
          <BarChart bars={bars} caption="Ventes par jour sur 14 jours" />
        </Panel>
        <Panel flush title="À surveiller" action={<Button variant="ghost" size="sm" onClick={() => go('alerts')}>Tout voir{alerts.count > 0 && ` (${alerts.count})`}<ArrowRight /></Button>}>
          {!alertRows.length ? <EmptyState icon={CircleCheck} title="Rien à signaler" description="Les stocks faibles et les dates proches s’affichent ici." /> : (
            <ul className="divide-y">
              {alertRows.slice(0, 5).map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{r.name}</span><span className="num block text-[13px] text-muted-foreground">{r.detail}</span></span>
                  {r.badge}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel flush title="Dernières ventes">
        {!recent.length ? <EmptyState icon={ReceiptText} title="Aucune vente enregistrée" action={<Button size="sm" onClick={() => go('sale')}>Faire une vente</Button>} /> : (
          <ul className="divide-y">
            {recent.map((s) => (
              <li key={s.id} className="flex items-center gap-4 px-4 py-2.5 text-sm">
                <span className="num w-20 shrink-0 text-muted-foreground">{isoDay(new Date(s.sold_at)) === today ? hour(s.sold_at) : new Date(s.sold_at).toLocaleDateString('fr', { day: 'numeric', month: 'short' })}</span>
                <span className="min-w-0 flex-1 truncate">{s.sale_items.map((i) => i.product_name).join(', ')}</span>
                <Badge variant={s.payment_method === 'Crédit' ? 'warning' : 'neutral'} className="hidden sm:inline-flex">{s.payment_method}</Badge>
                <span className="num shrink-0 font-medium">{formatMoney(s.total)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
