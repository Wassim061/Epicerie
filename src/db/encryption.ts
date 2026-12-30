import type { DBCore, DBCoreCursor, DBCoreTable, Middleware } from 'dexie'
import { open, seal } from '../features/security/vault'

type Row = Record<string, unknown> & { _e?: Uint8Array }

/** Chiffre chaque enregistrement. Seuls la clé et les index restent lisibles (nécessaires aux recherches). */
function wrapTable(table: DBCoreTable): DBCoreTable {
  const clear = [table.schema.primaryKey, ...table.schema.indexes].map((i) => i.keyPath as string)
  const enc = (row: Row) => {
    const sealed = seal(row, table.name)
    if (!sealed) return row
    return { ...Object.fromEntries(clear.filter((k) => row[k] !== undefined).map((k) => [k, row[k]])), _e: sealed }
  }
  const dec = (row: Row | undefined) => {
    if (!row?._e) return row
    const { _e, ...plain } = row
    return { ...open<Row>(_e, table.name), ...plain }
  }
  return {
    ...table,
    mutate: (req) => table.mutate(req.type === 'add' || req.type === 'put' ? { ...req, values: req.values.map(enc) } : req),
    get: (req) => table.get(req).then(dec),
    getMany: (req) => table.getMany(req).then((rows) => rows.map(dec)),
    query: (req) => table.query(req).then((res) => (req.values ? { ...res, result: res.result.map(dec) } : res)),
    openCursor: (req) => table.openCursor(req).then((cursor) => cursor && req.values
      ? (Object.create(cursor, { value: { get: () => dec(cursor.value as Row) } }) as DBCoreCursor) : cursor),
  }
}

export const encryption: Middleware<DBCore> = {
  stack: 'dbcore', name: 'encryption', level: -1, // au plus près d'IndexedDB
  create: (core) => ({ ...core, table: (name) => wrapTable(core.table(name)) }),
}
