import { secureStorage } from '../features/security/vault'

// Petites données gardées sur le téléphone pour ouvrir l'application hors ligne.
export function readCache<T>(key: string): T | null {
  try {
    const raw = secureStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function writeCache(key: string, value: unknown): void {
  try {
    if (value === null) secureStorage.removeItem(key)
    else secureStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Stockage indisponible : l'application reste utilisable en ligne.
  }
}
