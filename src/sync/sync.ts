import type { Category, Contact, EpicerieDB, Lot, Movement, Payment, Product, Purchase, Sale } from '../db/db'
import type { Json } from '../integrations/supabase/types'
import { supabase } from '../lib/supabase'

export interface SyncStatus {
  state: 'idle' | 'syncing' | 'done' | 'error'
  message: string
}

let status: SyncStatus = { state: 'idle', message: '' }
const listeners = new Set<() => void>()

function setStatus(state: SyncStatus['state'], message = '') {
  status = { state, message }
  listeners.forEach((listener) => listener())
}

export const getSyncStatus = () => status

export function subscribeSync(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Refuse d'envoyer les données d'un compte avec la session d'un autre. */
async function assertSession(db: EpicerieDB) {
  const { data } = await supabase.auth.getSession()
  if (data.session?.user.id !== db.userId) throw new Error('Session expirée : reconnexion nécessaire.')
}

async function push(db: EpicerieDB) {
  const operations = await db.outbox.orderBy('seq').toArray()
  for (const op of operations) {
    await assertSession(db)
    // op_id rend l'envoi rejouable sans doublon.
    const { error } = await supabase.rpc('apply_operation', {
      p_op_id: op.op_id,
      p_type: op.type,
      p_payload: op.payload as Json,
    })
    if (error) {
      const message = error.message.includes('products_barcode_unique')
        ? 'Ce code-barres est déjà utilisé par un autre produit.'
        : error.message
      // Codes 22, 23, P0 : données refusées. Les autres erreurs sont passagères.
      if (/^(22|23|P0)/.test(error.code)) await db.outbox.update(op.seq, { error: message })
      throw new Error(message)
    }
    await db.outbox.delete(op.seq)
  }
}

async function fetchAll<T>(table: string, columns: string): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from(table as 'products')
      .select(columns)
      .order('id')
      .range(from, from + 999)
    if (error) throw new Error(error.message)
    const page = data as unknown as T[]
    rows.push(...page)
    if (page.length < 1000) return rows
  }
}

async function pull(db: EpicerieDB) {
  await assertSession(db)
  const categories = await fetchAll<Category>('categories', 'id, name, deleted_at')
  const products = await fetchAll<Product>(
    'products',
    'id, category_id, name, barcode, purchase_price, sale_price, quantity, min_stock, deleted_at',
  )
  const sales = await fetchAll<Sale>('sales', 'id, customer_id, invoice_number, total, discount, payment_method, paid, sold_at, sale_items(id, product_id, product_name, quantity, unit_price, unit_cost)')
  const movements = await fetchAll<Movement>('stock_movements', 'id, product_id, type, quantity, reason, occurred_at, unit_cost')
  const purchases = await fetchAll<Purchase>('purchases', 'id, supplier_id, total, purchased_at, purchase_items(product_id, quantity)')
  const lots = await fetchAll<Lot>('product_lots', 'id, product_id, quantity_remaining, unit_cost, expiry_date')
  const customers = await fetchAll<Contact>('customers', 'id, name, phone, deleted_at')
  const payments = await fetchAll<Payment>('customer_payments', 'id, customer_id, amount, paid_at')
  await assertSession(db)
  await db.transaction('rw', [db.categories, db.products, db.sales, db.movements, db.purchases, db.lots, db.payments, db.customers, db.outbox], async () => {
    // Une modification locale arrivée entre-temps ne doit pas être écrasée.
    if ((await db.outbox.count()) > 0) return
    await db.categories.clear()
    await db.categories.bulkPut(categories)
    await db.products.clear()
    await db.products.bulkPut(products)
    await db.sales.clear()
    await db.sales.bulkPut(sales)
    await db.movements.clear()
    await db.movements.bulkPut(movements)
    await db.purchases.clear()
    await db.purchases.bulkPut(purchases)
    await db.lots.clear()
    await db.lots.bulkPut(lots)
    await db.customers.clear()
    await db.customers.bulkPut(customers)
    await db.payments.clear()
    await db.payments.bulkPut(payments)
  })
}

let next: EpicerieDB | null = null
let running = false

export async function syncNow(db: EpicerieDB): Promise<void> {
  if (!supabase || !navigator.onLine) return
  next = db
  if (running) return
  running = true
  try {
    while (next) {
      const current: EpicerieDB = next
      next = null
      setStatus('syncing')
      await push(current)
      await pull(current)
    }
    setStatus('done')
  } catch (error) {
    next = null
    setStatus('error', error instanceof Error ? error.message : 'Erreur inconnue')
  } finally {
    running = false
  }
}

/** Retire une modification refusée par le serveur (jamais une vente). */
export async function discardOperation(db: EpicerieDB, seq: number) {
  await db.outbox.delete(seq)
  await syncNow(db)
}
