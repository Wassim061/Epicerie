import type { EpicerieDB, Product } from '../../db/db'
import { queue } from '../manage/actions'

export interface ProductValues {
  name: string
  barcode: string
  category_id: string | null
  purchase_price: number
  sale_price: number
  quantity: number
  min_stock: number
  expiry_date: string
}

const newId = () => crypto.randomUUID()

/** Enregistre localement et met en file d'attente dans la même transaction. */
export async function saveProduct(db: EpicerieDB, values: ProductValues, existing: Product | null) {
  const barcode = values.barcode.trim() || null
  const id = existing?.id ?? newId()

  await db.transaction('rw', db.products, db.outbox, async () => {
    if (barcode) {
      const all = await db.products.toArray()
      const other = all.find((p) => p.barcode === barcode && p.id !== id && !p.deleted_at)
      if (other) throw new Error(`Code-barres déjà utilisé par « ${other.name} ».`)
    }
    const fields = {
      id,
      category_id: values.category_id,
      name: values.name.trim(),
      barcode,
      purchase_price: values.purchase_price,
      sale_price: values.sale_price,
      min_stock: values.min_stock,
    }
    await db.products.put({ ...fields, quantity: values.quantity, deleted_at: null })

    const at = new Date().toISOString()
    await queue(db, 'upsert_product', {
        ...fields,
        ...(existing
          // Valeurs connues avant la modification : le serveur détecte ainsi les conflits.
          ? { base: { name: existing.name, barcode: existing.barcode, purchase_price: existing.purchase_price, sale_price: existing.sale_price, min_stock: existing.min_stock, category_id: existing.category_id } }
          : { initial_quantity: values.quantity, lot_id: newId(), expiry_date: values.expiry_date || null }),
        at,
      })

    // Une quantité modifiée devient une correction de stock, visible dans l'historique.
    const difference: number = existing ? Math.round((values.quantity - existing.quantity) * 1000) / 1000 : 0
    if (difference !== 0) {
      await queue(db, 'stock_adjustment', {
          id: newId(),
          product_id: id,
          quantity: difference,
          reason_type: 'adjustment',
          new_lot_id: newId(),
          at,
        })
    }
  })
  return id
}

export async function deleteProduct(db: EpicerieDB, id: string) {
  await db.transaction('rw', db.products, db.outbox, async () => {
    await db.products.update(id, { deleted_at: new Date().toISOString() })
    await queue(db, 'delete_product', { id })
  })
}

export async function addCategory(db: EpicerieDB, name: string): Promise<string> {
  const id = newId()
  await db.transaction('rw', db.categories, db.outbox, async () => {
    await db.categories.add({ id, name: name.trim(), deleted_at: null })
    await queue(db, 'upsert_category', { id, name: name.trim() })
  })
  return id
}
