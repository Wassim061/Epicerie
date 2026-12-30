import type { Contact, Payment, Sale } from '../../db/db'

/** Compte de crédit de chaque client : pris, remboursé, reste et historique. */
export function creditAccounts(customers: Contact[], sales: Sale[], payments: Payment[]) {
  return customers.map((c) => {
    const own = sales.filter((s) => s.customer_id === c.id && s.payment_method === 'Crédit')
    const repaid = payments.filter((p) => p.customer_id === c.id)
    const bought = own.reduce((n, s) => n + s.total - s.paid, 0)
    const paid = repaid.reduce((n, p) => n + p.amount, 0)
    const history = [
      ...own.map((s) => ({ id: s.id, at: s.sold_at, amount: s.total - s.paid, items: s.sale_items })),
      ...repaid.map((p) => ({ id: p.id, at: p.paid_at, amount: p.amount, items: null })),
    ].sort((a, b) => b.at.localeCompare(a.at))
    return { ...c, bought, paid, debt: bought - paid, history }
  }).filter((c) => c.history.length)
}
