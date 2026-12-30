import type { Expense, Movement, Purchase, Sale } from '../../db/db'
import { isoDay } from '../../lib/date'
import { subtotal } from '../sales/actions'

const LOSSES = ['damaged', 'lost', 'expired']

/** Totaux entre deux jours inclus (AAAA-MM-JJ). Bénéfice = ventes − coût des produits vendus − pertes − dépenses. */
export function summarize(sales: Sale[], purchases: Purchase[], movements: Movement[], from: string, to: string, expenses: Expense[] = []) {
  const inRange = (date: string) => { const day = isoDay(new Date(date)); return day >= from && day <= to }
  const sold = sales.filter((s) => inRange(s.sold_at))
  const revenue = sold.reduce((n, s) => n + s.total, 0)
  const cost = sold.flatMap((s) => s.sale_items).reduce((n, i) => n + subtotal(i.quantity, i.unit_cost), 0)
  const bought = purchases.filter((p) => inRange(p.purchased_at)).reduce((n, p) => n + p.total, 0)
  const losses = movements.filter((m) => LOSSES.includes(m.type) && inRange(m.occurred_at))
    .reduce((n, m) => n + subtotal(-m.quantity, m.unit_cost ?? 0), 0)
  const spent = expenses.filter((e) => !e.deleted_at && e.spent_on >= from && e.spent_on <= to).reduce((n, e) => n + e.amount, 0)
  return { sold, revenue, cost, bought, losses, spent, profit: revenue - cost - losses - spent }
}

export function addDays(day: string, days: number): string {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number)
  return isoDay(new Date(y, m - 1, d + days))
}

/** Ventes regroupées par jour, ou par mois au-delà de deux mois. */
export function salesBars(sales: Sale[], from: string, to: string) {
  if (!from || !to || from > to) return []
  const monthly = addDays(from, 62) < to
  const totals = new Map<string, number>()
  for (const s of sales) {
    const day = isoDay(new Date(s.sold_at))
    if (day < from || day > to) continue
    const key = monthly ? day.slice(0, 7) : day
    totals.set(key, (totals.get(key) ?? 0) + s.total)
  }
  const keys: string[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const key = monthly ? day.slice(0, 7) : day
    if (keys.at(-1) !== key) keys.push(key)
  }
  return keys.map((key) => {
    const date = new Date(`${monthly ? `${key}-01` : key}T00:00`)
    return {
      key, value: totals.get(key) ?? 0,
      label: date.toLocaleDateString('fr', monthly ? { month: 'short' } : { day: 'numeric', month: 'short' }),
      title: date.toLocaleDateString('fr', monthly ? { month: 'long', year: 'numeric' } : { weekday: 'long', day: 'numeric', month: 'long' }),
    }
  })
}

/** Produits les plus vendus, en nombre de ventes ou en montant. */
export function topProducts(sales: Sale[], limit: number) {
  const rows = new Map<string, { id: string; name: string; times: number; quantity: number; amount: number }>()
  for (const item of sales.flatMap((s) => s.sale_items)) {
    const row = rows.get(item.product_id) ?? { id: item.product_id, name: item.product_name, times: 0, quantity: 0, amount: 0 }
    row.times += 1
    row.quantity = Math.round((row.quantity + item.quantity) * 1000) / 1000
    row.amount += subtotal(item.quantity, item.unit_price)
    rows.set(item.product_id, row)
  }
  return [...rows.values()].sort((a, b) => b.amount - a.amount).slice(0, limit)
}
