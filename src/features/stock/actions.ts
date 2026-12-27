import type { EpicerieDB } from '../../db/db'
import { queue } from '../manage/actions'

export type LossType = 'damaged' | 'lost' | 'expired'

const round = (n: number) => Math.round(n * 1000) / 1000

/** Retire la quantité des lots locaux : le lot qui expire en premier sort en premier. */
export async function consumeLots(db: EpicerieDB, productId: string, quantity: number) {
  const lots = await db.lots.filter((l) => l.product_id === productId && l.quantity_remaining > 0).toArray()
  lots.sort((a, b) => (a.expiry_date ?? '9999').localeCompare(b.expiry_date ?? '9999'))
  let left = quantity
  for (const lot of lots) {
    if (left <= 0) break
    const take = Math.min(left, lot.quantity_remaining)
    await db.lots.update(lot.id, { quantity_remaining: round(lot.quantity_remaining - take) })
    left = round(left - take)
  }
}

/** Sortie de stock comptée comme perte. Avec lotId, seul ce lot est diminué. */
export async function declareLoss(db: EpicerieDB, productId: string, type: LossType, quantity: number, lotId: string | null = null) {
  await db.transaction('rw', db.products, db.movements, db.lots, db.outbox, async () => {
    const p = await db.products.get(productId)
    if (!p) throw new Error('Produit introuvable.')
    if (quantity > p.quantity) throw new Error('Stock insuffisant.')
    const lot = lotId ? await db.lots.get(lotId) : undefined
    if (lot) await db.lots.update(lot.id, { quantity_remaining: round(lot.quantity_remaining - quantity) })
    else await consumeLots(db, productId, quantity)

    const id = crypto.randomUUID()
    const at = new Date().toISOString()
    await db.products.update(p.id, { quantity: round(p.quantity - quantity) })
    await db.movements.add({ id, product_id: p.id, type, quantity: -quantity, unit_cost: lot?.unit_cost ?? p.purchase_price, reason: null, occurred_at: at })
    await queue(db, 'stock_adjustment', { id, at, product_id: p.id, quantity, reason_type: type, lot_id: lotId, new_lot_id: crypto.randomUUID() })
  })
}
