/// <reference types="node" />
import 'fake-indexeddb/auto'
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// Vrai client + vraies migrations SQL (PostgreSQL embarqué) ; seuls le réseau et Auth sont simulés.
const server = vi.hoisted(() => ({ user: '', pg: null as any, dropReply: false }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: server.user } } } }) },
    rpc: async (name: string, a: any) => {
      if (name === 'my_account') return { data: (await server.pg.query('select public.my_account() as d')).rows[0].d, error: null }
      try {
        await server.pg.query('select public.apply_operation($1,$2,$3::jsonb)', [a.p_op_id, a.p_type, JSON.stringify(a.p_payload)])
      } catch (e: any) { return { error: { message: e.message, code: e.code } } }
      if (server.dropReply) { server.dropReply = false; return { error: { message: 'réseau coupé', code: '' } } }
      return { error: null }
    },
    from: (table: string) => ({ select: () => ({ order: () => ({ range: async () => {
      const child = table === 'sales' ? ['sale_items', 'sale_id'] : table === 'purchases' ? ['purchase_items', 'purchase_id'] : null
      const extra = child ? `, (select coalesce(json_agg(c), '[]') from public.${child[0]} c where c.${child[1]} = t.id) as ${child[0]}` : ''
      const r = await server.pg.query(`select coalesce(json_agg(x), '[]') as d from (select t.*${extra} from public.${table} t where t.store_id = private.my_store_id() order by t.id) x`)
      return { data: r.rows[0].d, error: null }
    } }) }) }),
  },
}))

const { default: Dexie } = await import('dexie')
const { createVault } = await import('../features/security/vault')
const { EpicerieDB } = await import('../db/db')
const { syncNow, getSyncStatus } = await import('../sync/sync')
const { saveProduct } = await import('../features/products/actions')
const { saveSale } = await import('../features/sales/actions')
const { savePurchase } = await import('../features/purchases/actions')
const { saveExpense } = await import('../features/expenses/actions')

const net = { onLine: true }
vi.stubGlobal('navigator', net)
const A = crypto.randomUUID(), B = crypto.randomUUID()
const login = async (user: string) => { server.user = user; await server.pg.query(`select set_config('app.uid', '${user}', false)`) }
const rows = async (sql: string) => (await server.pg.query(sql)).rows as any[]
const values = { name: 'Lait', barcode: '6130001', category_id: null, purchase_price: 100, sale_price: 150, quantity: 3, min_stock: 0, expiry_date: '' }

beforeAll(async () => {
  server.pg = new PGlite()
  await server.pg.exec(`create schema auth; create role anon; create role authenticated;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, created_at timestamptz default now(), last_sign_in_at timestamptz, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;`)
  for (const f of readdirSync('supabase/migrations').sort()) await server.pg.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'))
  for (const u of [B, A]) {
    await server.pg.query(`insert into auth.users (id, email) values ('${u}', '${u}@x.dz')`)
    await login(u)
    await server.pg.query(`select public.set_phone('${u === A ? '0555123456' : '0666000000'}')`)
    await server.pg.query(`select public.create_store('M')`)
  }
}, 60_000)

describe('synchronisation', () => {
  const phone = new EpicerieDB(A, 'phone'), pc = new EpicerieDB(A, 'pc')
  let id = ''
  const sell = (db: InstanceType<typeof EpicerieDB>, q: number) => saveSale(db, crypto.randomUUID(), [{ product_id: id, quantity: q }], 0, 'Espèces', 10_000)

  it('garde une vente hors ligne après fermeture, puis l’envoie', async () => {
    id = await saveProduct(phone, values, null)
    await syncNow(phone); await syncNow(pc)
    net.onLine = false
    await sell(phone, 2)
    await saveExpense(phone, 500, '')
    await syncNow(phone)
    phone.close(); await phone.open()
    const reopened = new EpicerieDB(A, 'phone')
    expect([await reopened.sales.count(), await reopened.expenses.count(), await reopened.outbox.count()]).toEqual([1, 1, 2])
    reopened.close()
    net.onLine = true
    await syncNow(phone)
    expect(await phone.outbox.count()).toBe(0)
  })

  it('conserve les deux ventes et signale la quantité manquante', async () => {
    await sell(pc, 2) // le second appareil croit encore avoir 3 unités
    await syncNow(pc)
    expect((await rows('select count(*)::int as n from public.sales'))[0].n).toBe(2)
    expect((await pc.shortages.toArray()).map((s) => Number(s.missing))).toEqual([1])
  })

  it('ne crée pas de doublon quand la réponse du serveur est perdue', async () => {
    await sell(phone, 1)
    server.dropReply = true
    await syncNow(phone)
    expect([getSyncStatus().state, await phone.outbox.count()]).toEqual(['error', 1])
    await syncNow(phone)
    expect(await phone.outbox.count()).toBe(0)
    expect((await rows('select count(*)::int as n from public.sales'))[0].n).toBe(3)
  })

  it('refuse d’écraser un produit modifié ailleurs, sans bloquer la vente suivante', async () => {
    await syncNow(phone); await syncNow(pc)
    await saveProduct(pc, { ...values, sale_price: 180 }, (await pc.products.get(id))!)
    await syncNow(pc)
    await saveProduct(phone, { ...values, sale_price: 160, quantity: 0 }, (await phone.products.get(id))!)
    await sell(phone, 1)
    await syncNow(phone)
    expect(getSyncStatus().message).toContain('Conflit')
    expect((await phone.outbox.toArray()).map((o) => o.type)).toEqual(['upsert_product'])
    expect((await rows('select sale_price::int as p from public.products'))[0].p).toBe(180)
  })

  it('n’envoie rien avec la session d’un autre compte', async () => {
    const other = new EpicerieDB(A, 'autre')
    await saveExpense(other, 100, 'privé')
    await login(B)
    await syncNow(other)
    expect(await other.outbox.count()).toBe(1)
    const bDb = new EpicerieDB(B, 'b')
    await syncNow(bDb)
    expect([await bDb.products.count(), await bDb.sales.count(), await bDb.expenses.count()]).toEqual([0, 0, 0])
  })

  it('synchronise avec les données chiffrées sur l’appareil', async () => {
    const mem: Record<string, string> = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v }, removeItem: (k: string) => { delete mem[k] }, key: () => null, length: 0 })
    await login(A)
    const db = new EpicerieDB(A, 'chiffre')
    await syncNow(db)
    await createVault('123456')
    net.onLine = false
    const before = (await rows('select count(*)::int as n from public.sales'))[0].n
    await sell(db, 1)
    net.onLine = true
    await syncNow(db)
    expect((await rows('select count(*)::int as n from public.sales'))[0].n).toBe(before + 1)
    expect((await db.products.get(id))!.name).toBe('Lait')
    const raw = new Dexie('epicerie-chiffre')
    await raw.open()
    expect(JSON.stringify(await raw.table('products').toArray())).not.toContain('Lait')
  })

  it('ne vide rien quand l’essai expire et ne redonne pas d’essai au même numéro', async () => {
    await login(A)
    const db = new EpicerieDB(A, 'phone')
    const before = await db.products.count()
    await server.pg.query(`update private.accounts set trial_ends_at = now() - interval '1 day' where user_id = '${A}'`)
    await server.pg.query(`update private.trial_phones set trial_ends_at = now() - interval '1 day'`)
    await syncNow(db)
    expect(getSyncStatus().message).toContain('Licence')
    expect(await db.products.count()).toBe(before)
    const C = crypto.randomUUID()
    await server.pg.query(`insert into auth.users (id, email) values ('${C}', 'c@x.dz')`)
    await login(C)
    await expect(server.pg.query(`select public.create_store('X')`)).rejects.toThrow('téléphone')
    await server.pg.query(`select public.set_phone('+213 555 12 34 56')`)
    expect((await rows('select public.my_account() as d'))[0].d.allowed).toBe(false)
  })

  it('ne laisse aucune fonction serveur ouverte aux visiteurs anonymes', async () => {
    const open = await rows(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prosecdef and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')
      and has_schema_privilege('anon', n.oid, 'usage')`)
    expect(open.map((r) => r.proname)).toEqual([])
  })

  it('n’invente pas de conflit après un achat suivi d’une modification hors ligne', async () => {
    await login(B)
    const db = new EpicerieDB(B, 'achat')
    const pid = await saveProduct(db, { ...values, name: '  Riz  ', barcode: '' }, null)
    await savePurchase(db, [{ productId: pid, quantity: 2, unitCost: 120, expiry: null }], null)
    await saveProduct(db, { ...values, name: 'Riz long', barcode: '' }, (await db.products.get(pid))!)
    await syncNow(db)
    expect([await db.outbox.count(), getSyncStatus().message]).toEqual([0, expect.not.stringContaining('Conflit')])
  })
})
