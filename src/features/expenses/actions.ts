import type { EpicerieDB, Expense } from '../../db/db'
import { isoDay } from '../../lib/date'
import { queue } from '../manage/actions'

export async function saveExpense(db: EpicerieDB, amount: number, note: string, existing: Expense | null = null) {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('Montant invalide.')
  const row: Expense = { id: existing?.id ?? crypto.randomUUID(), amount, note: note.trim() || null, spent_on: existing?.spent_on ?? isoDay(new Date()), deleted_at: null }
  await db.transaction('rw', db.expenses, db.outbox, async () => {
    await db.expenses.put(row)
    // Le serveur exige une catégorie : « autre » pour toutes les dépenses saisies ici.
    await queue(db, 'upsert_expense', { id: row.id, category: 'autre', amount, note: row.note, spent_on: row.spent_on })
  })
}

export async function deleteExpense(db: EpicerieDB, id: string) {
  await db.transaction('rw', db.expenses, db.outbox, async () => {
    await db.expenses.update(id, { deleted_at: new Date().toISOString() })
    await queue(db, 'delete_expense', { id })
  })
}
