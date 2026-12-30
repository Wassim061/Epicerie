import Dexie, { type EntityTable } from 'dexie'
import { encryption } from './encryption'

export interface Category {
  id: string
  name: string
  deleted_at: string | null
}

export interface Product {
  id: string
  category_id: string | null
  name: string
  barcode: string | null
  purchase_price: number // centimes
  sale_price: number // centimes
  quantity: number
  min_stock: number
  deleted_at: string | null
}

export interface SaleItem { id: string; product_id: string; product_name: string; quantity: number; unit_price: number; unit_cost: number }
export interface Contact { id: string; name: string; phone: string | null; deleted_at: string | null }
export interface Payment { id: string; customer_id: string; amount: number; paid_at: string }
export interface Movement { id: string; product_id: string; type: string; quantity: number; reason: string | null; occurred_at: string; unit_cost?: number }
export interface Lot { id: string; product_id: string; quantity_remaining: number; unit_cost: number; expiry_date: string | null }
export interface Purchase { id: string; supplier_id: string | null; total: number; purchased_at: string; purchase_items: { product_id: string; quantity: number }[] }
export interface Sale { customer_id?: string | null; id: string; invoice_number: string; total: number; discount: number; payment_method: string; paid: number; sold_at: string; sale_items: SaleItem[] }

/** Opération en attente d'envoi au serveur. */
export interface Operation {
  seq: number
  op_id: string
  type: string
  payload: Record<string, unknown>
  error: string | null
}

export interface Expense { id: string; amount: number; note: string | null; spent_on: string; deleted_at: string | null }
export interface Shortage { id: string; product_id: string; missing: number; occurred_at: string }

export class EpicerieDB extends Dexie {
  categories!: EntityTable<Category, 'id'>
  products!: EntityTable<Product, 'id'>
  outbox!: EntityTable<Operation, 'seq'>
  sales!: EntityTable<Sale, 'id'>
  suppliers!: EntityTable<Contact, 'id'>
  customers!: EntityTable<Contact, 'id'>
  movements!: EntityTable<Movement, 'id'>
  purchases!: EntityTable<Purchase, 'id'>
  lots!: EntityTable<Lot, 'id'>
  payments!: EntityTable<Payment, 'id'>
  expenses!: EntityTable<Expense, 'id'>
  shortages!: EntityTable<Shortage, 'id'>
  readonly userId: string

  constructor(userId: string, storeId: string) {
    // Une base par magasin : les comptes ne se mélangent jamais sur le téléphone.
    super(`epicerie-${storeId}`)
    this.userId = userId
    this.use(encryption)
    this.version(1).stores({ categories: 'id', products: 'id', outbox: '++seq' })
    this.version(2).stores({ sales: 'id, sold_at' })
    this.version(3).stores({ suppliers: 'id', customers: 'id', movements: 'id, occurred_at', purchases: 'id' })
    this.version(4).stores({ lots: 'id' })
    this.version(5).stores({ payments: 'id' })
    this.version(6).stores({ expenses: 'id', shortages: 'id' })
    // Le stock ne descend jamais sous 0.
    this.products.hook('creating', (_key, p) => { p.quantity = Math.max(p.quantity, 0) })
    this.products.hook('updating', (changes) => ((changes as { quantity?: number }).quantity ?? 0) < 0 ? { quantity: 0 } : undefined)
  }
}

const databases = new Map<string, EpicerieDB>()

export function getDb(userId: string, storeId: string): EpicerieDB {
  let db = databases.get(storeId)
  if (!db) {
    db = new EpicerieDB(userId, storeId)
    databases.set(storeId, db)
  }
  return db
}

/** Produit technique qui porte les articles sans code-barres (pain...). Masqué des listes. */
export const DIVERS = 'Article sans code-barres'
