/** Coffre : une clé AES-256 aléatoire chiffre les données ; elle est elle-même chiffrée par le PIN et par le code de secours. */
import { gcm } from '@noble/ciphers/aes.js'

export const VAULT_KEY = 'epicerie-vault'
const ITERATIONS = 600_000
interface Wrap { salt: string; data: string }
export interface Meta { pin: Wrap; rec: Wrap; pending: boolean; off: boolean }

let dek: Uint8Array | null = null // en mémoire seulement

const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s) }
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const text = (s: string) => new TextEncoder().encode(s)
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

/** IV neuf de 12 octets à chaque chiffrement, placé devant le texte chiffré. */
function encrypt(key: Uint8Array, plain: Uint8Array, aad: string) {
  const iv = random(12)
  const body = gcm(key, iv, text(aad)).encrypt(plain)
  const out = new Uint8Array(12 + body.length)
  out.set(iv); out.set(body, 12)
  return out
}
const decrypt = (key: Uint8Array, data: Uint8Array, aad: string) => gcm(key, data.slice(0, 12), text(aad)).decrypt(data.slice(12))

async function derive(secret: string, salt: string) {
  const base = await crypto.subtle.importKey('raw', text(secret), 'PBKDF2', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: ITERATIONS }, base, 256))
}
async function wrap(secret: string, key: Uint8Array): Promise<Wrap> {
  const salt = b64(random(16))
  return { salt, data: b64(encrypt(await derive(secret, salt), key, 'dek')) }
}
async function unwrap(secret: string, w: Wrap) {
  const kek = await derive(secret, w.salt)
  try { return decrypt(kek, unb64(w.data), 'dek') } catch { return null }
}

export function readMeta(): Meta | null {
  try { return JSON.parse(localStorage.getItem(VAULT_KEY) ?? 'null') as Meta | null } catch { return null }
}
export function writeMeta(meta: Meta | null) {
  if (meta) localStorage.setItem(VAULT_KEY, JSON.stringify(meta))
  else localStorage.removeItem(VAULT_KEY)
}
export const vaultActive = () => readMeta() !== null
export const unlocked = () => dek !== null
export const lockVault = () => { dek?.fill(0); dek = null }

export function checkSecret(secret: string) {
  if (!/^(\d{4}|\d{6})$/.test(secret) && secret.length < 10) throw new Error('Choisissez 4 ou 6 chiffres, ou une phrase d’au moins 10 caractères.')
}
const normalize = (code: string) => code.toLowerCase().replace(/[^0-9a-f]/g, '')

export async function createVault(secret: string): Promise<string> {
  checkSecret(secret)
  if (vaultActive()) throw new Error('Le chiffrement est déjà actif.')
  const key = random(32)
  const code = [...random(16)].map((b) => b.toString(16).padStart(2, '0')).join('')
  writeMeta({ pin: await wrap(secret, key), rec: await wrap(code, key), pending: true, off: false })
  dek = key
  return code.match(/.{4}/g)!.join('-')
}

export async function unlock(secret: string, recovery = false) {
  const meta = readMeta()
  const key = meta && await unwrap(recovery ? normalize(secret) : secret, recovery ? meta.rec : meta.pin)
  if (key) dek = key
  return !!key
}

/** Nouveau PIN : seule l'enveloppe de la clé change, les données ne sont pas réécrites. */
export async function replaceSecret(next: string) {
  checkSecret(next)
  const meta = readMeta()
  if (!meta || !dek) throw new Error('Coffre verrouillé.')
  writeMeta({ ...meta, pin: await wrap(next, dek) })
}

/** null : écriture en clair (pas de coffre). Coffre verrouillé : refus, jamais d'écriture en clair. */
export function seal(value: unknown, aad: string): Uint8Array | null {
  const meta = readMeta()
  if (!meta || meta.off) return null
  if (!dek) throw new Error('Données verrouillées.')
  return encrypt(dek, text(JSON.stringify(value)), aad)
}
export function open<T>(data: Uint8Array, aad: string): T {
  if (!dek) throw new Error('Données verrouillées.')
  return JSON.parse(new TextDecoder().decode(decrypt(dek, data, aad))) as T
}

export const isSensitive = (key: string) => key.startsWith('sb-') || /^epicerie-(identity|store|account|cart)/.test(key)

/** localStorage qui chiffre la session Supabase et les informations du compte. */
export const secureStorage = {
  getItem(key: string): string | null {
    const raw = localStorage.getItem(key)
    if (!raw?.startsWith('{"_e":')) return raw
    return open<string>(unb64((JSON.parse(raw) as { _e: string })._e), key)
  },
  setItem(key: string, value: string) {
    const sealed = isSensitive(key) ? seal(value, key) : null
    localStorage.setItem(key, sealed ? JSON.stringify({ _e: b64(sealed) }) : value)
  },
  removeItem(key: string) { localStorage.removeItem(key) },
}
