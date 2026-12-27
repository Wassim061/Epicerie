import type { EpicerieDB } from '../../db/db'
import { queue } from '../manage/actions'

export interface PurchaseLine { productId: string; quantity: number; unitCost: number; expiry: string | null }

/** Livraison d'un fournisseur : un seul bon, une ligne et un lot par produit. */
export async function savePurchase(db: EpicerieDB, lines: PurchaseLine[], supplierId: string | null) {
  if (!lines.length) throw new Error('Ajoutez au moins un produit.')
  await db.transaction('rw', [db.products, db.movements, db.purchases, db.lots, db.outbox], async () => {
    const id = crypto.randomUUID()
    const at = new Date().toISOString()
    const items = []
    for (const line of lines) {
      const p = await db.products.get(line.productId)
      if (!p) throw new Error('Produit introuvable.')
      const lotId = crypto.randomUUID()
      const { quantity, unitCost, expiry } = line
      await db.products.update(p.id, { quantity: Math.round((p.quantity + quantity) * 1000) / 1000, purchase_price: unitCost })
      // Un stock négatif est d'abord comblé (même règle que le serveur).
      await db.lots.add({ id: lotId, product_id: p.id, quantity_remaining: Math.max(0, quantity + Math.min(0, p.quantity)), unit_cost: unitCost, expiry_date: expiry })
      await db.movements.add({ id: crypto.randomUUID(), product_id: p.id, type: 'purchase', quantity, unit_cost: unitCost, reason: null, occurred_at: at })
      items.push({ id: crypto.randomUUID(), lot_id: lotId, product_id: p.id, quantity, unit_cost: unitCost, expiry_date: expiry })
    }
    await db.purchases.add({
      id, supplier_id: supplierId, purchased_at: at,
      total: items.reduce((s, i) => s + Math.round(i.quantity * i.unit_cost), 0),
      purchase_items: items.map(({ product_id, quantity }) => ({ product_id, quantity })),
    })
    await queue(db, 'create_purchase', { id, at, supplier_id: supplierId, items })
  })
}
