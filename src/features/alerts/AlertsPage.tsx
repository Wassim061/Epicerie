import { CalendarClock, PackageCheck } from 'lucide-react'
import { toast } from 'sonner'
import type { Go } from '../../app/navigation'
import { confirmAction } from '../../components/shop/confirm'
import { EmptyState, Panel, StockBadge } from '../../components/shop/kit'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import type { EpicerieDB } from '../../db/db'
import { toInput } from '../../lib/money'
import { declareLoss } from '../stock/actions'
import { expiryLabel, type useAlerts } from './useAlerts'

export default function AlertsPage({ db, go, alerts }: { db: EpicerieDB; go: Go; alerts: ReturnType<typeof useAlerts> }) {
  const { lowStock, expiring, limit } = alerts

  async function remove({ lot, product, quantity }: (typeof expiring)[number]) {
    const ok = await confirmAction({
      title: `Retirer ${toInput(quantity)} × ${product.name} ?`, description: 'La quantité quitte le stock et compte comme une perte dans le bilan.',
      action: 'Retirer du stock', destructive: true,
    })
    if (!ok) return
    try {
      await declareLoss(db, product.id, 'expired', quantity, lot.id)
      toast.success('Produit retiré et compté en perte.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Retrait impossible.')
    }
  }

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <Panel flush title={`Dates d’expiration (${expiring.length})`} description={`Dans ${limit} jours ou moins`} action={<Button variant="ghost" size="sm" onClick={() => go('settings', 'store')}>Régler le délai</Button>}>
        {!expiring.length ? <EmptyState icon={CalendarClock} title="Aucune date proche" description="Indiquez la date d’expiration à l’achat pour être prévenu à temps." /> : (
          <ul className="divide-y">
            {expiring.map((e) => (
              <li key={e.lot.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.product.name} <span className="num font-normal text-muted-foreground">× {toInput(e.quantity)}</span></p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                    <Badge variant={e.days < 0 ? 'danger' : 'warning'}>{expiryLabel(e.days)}</Badge>
                    <span className="num">{new Date(`${e.lot.expiry_date}T00:00`).toLocaleDateString('fr')}</span>
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={() => void remove(e)}>Retirer</Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel flush title={`Stock sous le seuil (${lowStock.length})`} action={<Button variant="ghost" size="sm" onClick={() => go('purchase')}>Saisir un achat</Button>}>
        {!lowStock.length ? <EmptyState icon={PackageCheck} title="Tous les stocks sont suffisants" /> : (
          <ul className="divide-y">
            {lowStock.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0"><p className="truncate text-sm font-medium">{p.name}</p><p className="num text-[13px] text-muted-foreground">Stock {toInput(p.quantity)}, seuil {toInput(p.min_stock)}</p></div>
                <StockBadge quantity={p.quantity} min={p.min_stock} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
