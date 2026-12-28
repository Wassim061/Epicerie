
import type { EpicerieDB } from '../../db/db'
import { savePurchase } from '../purchases/actions'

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

      await db.products.update(productId, {
        quantity: nextQuantity,
        ...(type === 'purchase' && cost !== null
          ? { purchase_price: cost }
          : {})
      })

      if (quantity > 0 && type === 'purchase') {
        await db.lots.add({
          id: crypto.randomUUID(),
          product_id: productId,
          quantity_remaining: quantity,
          unit_cost: unitCost,
          expiry_date: null
        })
      } else if (quantity < 0) {
        const lots = await db.lots
          .filter(l => l.product_id === productId && l.quantity_remaining > 0)
          .toArray()

        lots.sort((a, b) =>
          (a.expiry_date ?? '9999').localeCompare(b.expiry_date ?? '9999')
        )

        let remaining = Math.abs(quantity)

        for (const lot of lots) {
          if (remaining <= 0) break

          const take = Math.min(remaining, lot.quantity_remaining)

          await db.lots.update(lot.id, {
            quantity_remaining: Math.round(
              (lot.quantity_remaining - take) * 1000
            ) / 1000
          })

          remaining = Math.round((remaining - take) * 1000) / 1000
        }
      }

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
