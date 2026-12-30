import { DIVERS } from '../../db/db'
import { useLiveQuery } from 'dexie-react-hooks'
import type { EpicerieDB } from '../../db/db'
import { daysUntil } from '../../lib/date'
import { readCache } from '../../lib/localCache'

export const EXPIRY_KEY = 'epicerie-expiry-days'
export const expiryDays = () => readCache<number>(EXPIRY_KEY) ?? 10

export function useAlerts(db: EpicerieDB) {
  const products = useLiveQuery(() => db.products.filter((p) => !p.deleted_at && p.name !== DIVERS).toArray(), [db]) ?? []
  const lots = useLiveQuery(() => db.lots.toArray(), [db]) ?? []
  const limit = expiryDays()

  const lowStock = products.filter((p) => p.quantity <= p.min_stock)
  const expiring = lots
    .flatMap((lot) => {
      const product = products.find((p) => p.id === lot.product_id)
      if (!product || !lot.expiry_date) return []
      const quantity = Math.min(lot.quantity_remaining, product.quantity)
      const days = daysUntil(lot.expiry_date)
      return quantity > 0 && days <= limit ? [{ lot, product, quantity, days }] : []
    })
    .sort((a, b) => a.days - b.days)

  return { lowStock, expiring, count: lowStock.length + expiring.length, limit }
}

export const expiryLabel = (days: number) =>
  days < 0 ? `Périmé depuis ${-days} jour${days < -1 ? 's' : ''}` : days === 0 ? 'Expire aujourd’hui' : `Expire dans ${days} jour${days > 1 ? 's' : ''}`
