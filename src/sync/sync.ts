import type { Category, Contact, Expense, Shortage, EpicerieDB, Lot, Movement, Payment, Product, Purchase, Sale } from '../db/db'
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
  if (operations.length) { await assertLicence(); written.delete(db) }
  let refused = ''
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
      if (!/^(22|23|P0)/.test(error.code)) throw new Error(message)
      // Une donnée refusée reste en attente sans bloquer les ventes suivantes.
      await db.outbox.update(op.seq, { error: message })
      refused ||= message
      continue
    }
    await db.outbox.delete(op.seq)
  }
  if (refused) throw new Error(refused)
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
  const [categories, products, sales, movements, purchases, lots, customers, payments, expenses, shortages] = await Promise.all([
    fetchAll<Category>('categories', 'id, name, deleted_at'),
    fetchAll<Product>(
    'products',
    'id, category_id, name, barcode, purchase_price, sale_price, quantity, min_stock, deleted_at',
  ),
    fetchAll<Sale>('sales', 'id, customer_id, invoice_number, total, discount, payment_method, paid, sold_at, sale_items(id, product_id, product_name, quantity, unit_price, unit_cost)'),
    fetchAll<Movement>('stock_movements', 'id, product_id, type, quantity, reason, occurred_at, unit_cost'),
    fetchAll<Purchase>('purchases', 'id, supplier_id, total, purchased_at, purchase_items(product_id, quantity)'),
    fetchAll<Lot>('product_lots', 'id, product_id, quantity_remaining, unit_cost, expiry_date'),
    fetchAll<Contact>('customers', 'id, name, phone, deleted_at'),
    fetchAll<Payment>('customer_payments', 'id, customer_id, amount, paid_at'),
    fetchAll<Expense>('expenses', 'id, amount, note, spent_on, deleted_at'),
    fetchAll<Shortage & { resolved_at: string | null }>('stock_shortages', 'id, product_id, missing, occurred_at, resolved_at').catch(() => null)
  ])
  // Licence expirée : le serveur renvoie des listes vides, qui ne doivent rien effacer ici.
  await assertLicence()
  await assertSession(db)
  await db.transaction('rw', [db.expenses, db.shortages, db.categories, db.products, db.sales, db.movements, db.purchases, db.lots, db.payments, db.customers, db.outbox], async () => {
    // Une modification locale arrivée entre-temps ne doit pas être écrasée.
    if ((await db.outbox.count()) > 0) return
    await replace(db, db.categories, categories)
    await replace(db, db.products, products)
    await replace(db, db.sales, sales)
    await replace(db, db.movements, movements)
    await replace(db, db.purchases, purchases)
    await replace(db, db.lots, lots)
    await replace(db, db.customers, customers)
    await replace(db, db.payments, payments)
    await replace(db, db.expenses, expenses)
    if (shortages) await replace(db, db.shortages, shortages.filter((r) => !r.resolved_at))
  })
}

/** Dernier contenu écrit par table : évite de réécrire (et rechiffrer) des données identiques. */
const written = new WeakMap<EpicerieDB, Map<string, string>>()

async function replace<T>(db: EpicerieDB, table: { name: string; clear(): PromiseLike<unknown>; bulkPut(rows: T[]): PromiseLike<unknown>; count(): PromiseLike<number> }, rows: T[]) {
  const cache = written.get(db) ?? new Map<string, string>()
  written.set(db, cache)
  // La marque d'abandon invalide aussi le cache des autres onglets.
  const next = (globalThis.localStorage?.getItem('epicerie-discard') ?? '') + JSON.stringify(rows)
  if (cache.get(table.name) === next && (await table.count()) === rows.length) return
  await table.clear()
  await table.bulkPut(rows)
  cache.set(table.name, next)
}

async function assertLicence() {
  const { data, error } = await supabase.rpc('my_account')
  if (error) throw new Error(error.message)
  if (!(data as { allowed?: boolean } | null)?.allowed) throw new Error('Licence expirée ou compte bloqué : vos données restent sur cet appareil.')
}

export let lastSyncAt = 0

let next: EpicerieDB | null = null
let running = false
let active: EpicerieDB | null = null
let again = false

export async function syncNow(db: EpicerieDB): Promise<void> {
  if (!supabase || !navigator.onLine) return
  if (running) {
    // Même magasin : un nouveau passage ne sert que s'il reste des opérations.
    if (db === active) again = true
    else next = db
    return
  }
  next = db
  running = true
  try {
    while (next) {
      const current: EpicerieDB = next
      next = null
      active = current
      again = false
      setStatus('syncing')
      await push(current)
      await pull(current)
      lastSyncAt = Date.now()
      if (again && !next && (await current.outbox.count()) > 0) next = current
    }
    setStatus('done')
  } catch (error) {
    next = null
    setStatus('error', error instanceof Error ? error.message : 'Erreur inconnue')
  } finally {
    running = false
    active = null
  }
}

/** Retire une modification refusée par le serveur (jamais une vente). */
export async function discardOperation(db: EpicerieDB, seq: number) {
  await db.outbox.delete(seq)
  written.delete(db)
  globalThis.localStorage?.setItem('epicerie-discard', String(Date.now()))
  await syncNow(db)
}
