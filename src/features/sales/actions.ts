import { DIVERS, type EpicerieDB, type Sale } from '../../db/db'
import { saveProduct } from '../products/actions'
import { consumeLots } from '../stock/actions'

export interface Line { product_id: string; quantity: number; name?: string; price?: number } // name + price : article libre

export const subtotal = (quantity: number, price: number) => Math.round(quantity * price)

/** Vente, stock et file d'attente dans une seule transaction. Le même id n'est enregistré qu'une fois. */
export async function saveSale(db: EpicerieDB, id: string, lines: Line[], discount: number, method: string, received: number, customerId: string | null = null): Promise<Sale> {
  let divers = await db.products.filter((p) => p.name === DIVERS && !p.deleted_at).first()
  if (!divers && lines.some((l) => !l.product_id)) {
    await saveProduct(db, { name: DIVERS, barcode: '', category_id: null, purchase_price: 0, sale_price: 0, quantity: 0, min_stock: 0, expiry_date: '' }, null)
    divers = await db.products.filter((p) => p.name === DIVERS && !p.deleted_at).first()
  }
  return db.transaction('rw', db.products, db.sales, db.outbox, db.movements, db.lots, async () => {
    const existing = await db.sales.get(id)
    if (existing) return existing
    if (!lines.length) throw new Error('Panier vide.')
    const items = []
    for (const line of lines) {
      const p = await db.products.get(line.product_id || divers!.id)
      if (!p || p.deleted_at) throw new Error('Produit introuvable.')
      if (!(line.quantity > 0)) throw new Error(`Quantité invalide : ${p.name}`)
      // Vente permise même sans stock (achat pas encore saisi) : le stock devient négatif,
      // le coût reste le dernier prix d'achat, et le prochain achat comble le manque.
      items.push({ id: crypto.randomUUID(), product_id: p.id, product_name: line.name ?? p.name, quantity: line.quantity, unit_price: line.price ?? p.sale_price, unit_cost: p.purchase_price })
      await consumeLots(db, p.id, line.quantity)
      await db.products.update(p.id, { quantity: Math.round((p.quantity - line.quantity) * 1000) / 1000 })
    }
    const total = items.reduce((s, i) => s + subtotal(i.quantity, i.unit_price), 0) - discount
    if (discount < 0 || total < 0) throw new Error('Remise invalide.')
    if (method === 'Crédit' && !customerId) throw new Error('Choisissez le client.')
    const paid = method === 'Espèces' ? received : method === 'Crédit' ? 0 : total
    if (method !== 'Crédit' && paid < total) throw new Error('Montant reçu insuffisant.')
    const at = new Date()
    const sale: Sale = {
      id, customer_id: customerId, total, discount, paid, payment_method: method, sold_at: at.toISOString(), sale_items: items,
      invoice_number: `F-${at.toISOString().slice(0, 10).replaceAll('-', '')}-${id.slice(0, 8).toUpperCase()}`,
    }
    await db.sales.add(sale)
    await db.movements.bulkAdd(items.map((i) => ({ id: i.id, product_id: i.product_id, type: 'sale', quantity: -i.quantity, unit_cost: i.unit_cost, reason: null, occurred_at: sale.sold_at })))
    await db.outbox.add({ op_id: crypto.randomUUID(), type: 'create_sale', error: null,
      payload: { id, invoice_number: sale.invoice_number, at: sale.sold_at, items, discount, payment_method: method, paid, customer_id: customerId } })
    return sale
  })
}
