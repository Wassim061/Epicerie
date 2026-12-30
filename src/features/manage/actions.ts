
import type { EpicerieDB } from '../../db/db'
import { savePurchase } from '../purchases/actions'
import { consumeLots } from '../stock/actions'

export const queue = (
  db: EpicerieDB,
  type: string,
  payload: Record<string, unknown>
) =>
  db.outbox.add({
    op_id: crypto.randomUUID(),
    type,
    payload,
    error: null
  })

/** Enregistre un mouvement manuel de stock. */
export async function moveStock(
  db: EpicerieDB,
  productId: string,
  type: string,
  quantity: number,
  cost: number | null,
  supplierId: string | null,
  reason: string
) {
  if (!Number.isFinite(quantity) || quantity === 0) {
    throw new Error('Quantité invalide.')
  }

  if (!['purchase', 'damaged', 'lost', 'expired', 'adjustment'].includes(type)) {
    throw new Error('Type de mouvement invalide.')
  }

  // Une entrée de marchandises est un achat : le serveur ne l'accepte que sous cette forme.
  if (type === 'purchase') {
    if (quantity < 0) throw new Error('Quantité invalide.')
    const item = await db.products.get(productId)
    if (!item || item.deleted_at) throw new Error('Produit introuvable.')
    await savePurchase(db, [{ productId, quantity, unitCost: cost ?? item.purchase_price, expiry: null }], supplierId)
    return
  }

  return db.transaction(
    'rw',
    db.products,
    db.movements,
    db.lots,
    db.purchases,
    db.outbox,
    async () => {
      const product = await db.products.get(productId)

      if (!product || product.deleted_at) {
        throw new Error('Produit introuvable.')
      }

      const nextQuantity = Math.round(
        (product.quantity + quantity) * 1000
      ) / 1000

      if (nextQuantity < 0) {
        throw new Error('Stock insuffisant.')
      }

      const id = crypto.randomUUID()
      const at = new Date().toISOString()
      const unitCost = cost ?? product.purchase_price

      await db.products.update(productId, { quantity: nextQuantity })
      if (quantity < 0) await consumeLots(db, productId, -quantity)

      await db.movements.add({
        id,
        product_id: productId,
        type,
        quantity,
        unit_cost: unitCost,
        reason: reason.trim() || null,
        occurred_at: at
      })

      await queue(db, 'stock_adjustment', {
        id,
        at,
        product_id: productId,
        quantity,
        reason_type: type,
        supplier_id: supplierId,
        new_lot_id: crypto.randomUUID()
      })

      return id
    }
  )
}
