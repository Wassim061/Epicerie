import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it, vi } from 'vitest'
import { EpicerieDB } from '../db/db'
import { isIdle, IDLE } from '../features/security/PinLock'
import { disableProtection, enableProtection, finishPending, unsentCount, wipeDevice } from '../features/security/protect'
import { lockVault, open, readMeta, replaceSecret, seal, secureStorage, unlock } from '../features/security/vault'

const mem: Record<string, string> = {}
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v }, removeItem: (k: string) => { delete mem[k] },
  key: (i: number) => Object.keys(mem)[i] ?? null, get length() { return Object.keys(mem).length },
})

async function disk() {
  const raw = new Dexie('epicerie-s')
  await raw.open()
  const all = await Promise.all(raw.tables.map((t) => t.toArray()))
  raw.close()
  return JSON.stringify(all.map((rows) => rows.map((r) => ({ ...r, _e: r._e && Buffer.from(r._e).toString('latin1') })))) + JSON.stringify(mem)
}
const product = { id: 'p1', category_id: null, name: 'Café secret', barcode: '999888', purchase_price: 1, sale_price: 2, quantity: 3, min_stock: 0, deleted_at: null }

describe('chiffrement local', () => {
  let code = ''
  const db = new EpicerieDB('u', 's')

  it('chiffre les données existantes sans les perdre', async () => {
    await db.products.add(product)
    await db.outbox.add({ op_id: 'o', type: 't', payload: { n: 'Café secret' }, error: null })
    secureStorage.setItem('sb-x-auth-token', 'jeton-secret')
    expect(await disk()).toContain('Café secret')
    code = await enableProtection('482913')
    const stored = await disk()
    for (const secret of ['Café secret', '999888', 'jeton-secret', '482913', code.replaceAll('-', '')]) expect(stored).not.toContain(secret)
    expect(await db.products.get('p1')).toEqual(product)
    expect((await db.products.filter((p) => p.barcode === '999888').toArray()).length).toBe(1)
    await db.products.update('p1', { quantity: 2 })
    expect((await db.products.toArray())[0]!.quantity).toBe(2)
    expect((await db.outbox.toArray())[0]!.seq).toBe(1)
    expect(secureStorage.getItem('sb-x-auth-token')).toBe('jeton-secret')
  })

  it('utilise un IV différent et détecte une altération', () => {
    const a = seal('même', 't')!, b = seal('même', 't')!
    expect(a).not.toEqual(b)
    a[a.length - 1]! ^= 1
    expect(() => open(a, 't')).toThrow()
  })

  it('verrouille : ni lecture ni écriture, mauvais PIN refusé, données persistantes', async () => {
    lockVault(); db.close()
    const again = new EpicerieDB('u', 's')
    await expect(again.products.get('p1')).rejects.toThrow()
    await expect(again.products.add({ ...product, id: 'p2' })).rejects.toThrow()
    expect(await unlock('000000')).toBe(false)
    expect(await unlock('482913')).toBe(true)
    expect((await again.products.get('p1'))!.name).toBe('Café secret')
    expect([isIdle(0, IDLE - 1), isIdle(0, IDLE)]).toEqual([false, true])
  })

  it('récupère avec le code de secours et change le PIN', async () => {
    lockVault()
    expect(await unlock('0000-0000', true)).toBe(false)
    expect(await unlock(code, true)).toBe(true)
    await replaceSecret('7351')
    lockVault()
    expect(await unlock('482913')).toBe(false)
    expect(await unlock('7351')).toBe(true)
  })

  it('reprend une activation interrompue, désactive, puis efface', async () => {
    localStorage.setItem('epicerie-vault', JSON.stringify({ ...readMeta()!, pending: true }))
    await finishPending()
    expect(readMeta()!.pending).toBe(false)
    await disableProtection()
    expect(await disk()).toContain('Café secret')
    expect(await unsentCount()).toBe(1)
    await wipeDevice()
    expect(await Dexie.getDatabaseNames()).not.toContain('epicerie-s')
  })
})
