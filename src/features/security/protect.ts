import Dexie from 'dexie'
import { EpicerieDB } from '../../db/db'
import { createVault, isSensitive, readMeta, secureStorage, VAULT_KEY, writeMeta } from './vault'

const databases = async () => (await Dexie.getDatabaseNames()).filter((n) => n.startsWith('epicerie-'))
const keys = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!)

/** Réécrit tout (chiffré ou en clair selon le coffre). Rejouable après une interruption. */
async function rewrite() {
  for (const name of await databases()) {
    const db = new EpicerieDB('', name.slice('epicerie-'.length))
    await db.transaction('rw', db.tables, async () => {
      for (const table of db.tables) await table.bulkPut(await table.toArray())
    })
    db.close()
  }
  for (const key of keys().filter(isSensitive)) secureStorage.setItem(key, secureStorage.getItem(key)!)
}

/** Termine une activation ou une désactivation. À appeler après chaque déverrouillage. */
export async function finishPending() {
  const meta = readMeta()
  if (!meta || (!meta.pending && !meta.off)) return
  await rewrite()
  if (meta.off) writeMeta(null)
  else writeMeta({ ...readMeta()!, pending: false })
}

export async function enableProtection(secret: string) {
  const recovery = await createVault(secret)
  keys().filter((k) => k.startsWith('epicerie-pin')).forEach((k) => localStorage.removeItem(k))
  await finishPending()
  return recovery
}

export async function disableProtection() {
  writeMeta({ ...readMeta()!, off: true })
  await finishPending()
}

export async function unsentCount() {
  let total = 0
  for (const name of await databases()) {
    const db = new Dexie(name)
    await db.open()
    if (db.tables.some((t) => t.name === 'outbox')) total += await db.table('outbox').count()
    db.close()
  }
  return total
}

/** Dernier recours sans PIN ni code de secours : efface tout sur cet appareil. */
export async function wipeDevice() {
  for (const name of await databases()) await Dexie.delete(name)
  keys().filter((k) => isSensitive(k) || k === VAULT_KEY).forEach((k) => localStorage.removeItem(k))
}
