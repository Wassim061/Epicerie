import { describe, expect, it } from 'vitest'
import type { Movement, Sale } from '@/db/db'
import { creditAccounts } from '@/features/credit/accounts'
import { summarize } from '@/features/stats/summary'

const sale = (over: Partial<Sale>): Sale => ({
  id: 's', invoice_number: 'F', total: 20000, discount: 0, payment_method: 'Espèces', paid: 20000, sold_at: '2026-12-10T10:00:00',
  sale_items: [{ id: 'i', product_id: 'p', product_name: 'Lait', quantity: 2, unit_price: 10000, unit_cost: 8000 }], ...over,
})

describe('bilan et crédit', () => {
  it('bénéfice = ventes − coût des produits vendus − pertes, sur la période', () => {
    const loss: Movement = { id: 'm', product_id: 'p', type: 'lost', quantity: -1, unit_cost: 1000, reason: null, occurred_at: '2026-12-10T11:00:00' }
    const result = summarize([sale({}), sale({ id: 'old', sold_at: '2026-11-30T10:00:00' })], [], [loss], '2026-12-01', '2026-12-31')
    expect(result.revenue).toBe(20000)
    expect(result.profit).toBe(3000)
  })
  it('reste à payer = pris à crédit − remboursé', () => {
    const [account] = creditAccounts([{ id: 'c', name: 'Ali', phone: null, deleted_at: null }],
      [sale({ customer_id: 'c', payment_method: 'Crédit', paid: 0 })], [{ id: 'r', customer_id: 'c', amount: 5000, paid_at: '2026-12-11T10:00:00' }])
    expect(account?.debt).toBe(15000)
  })
})
