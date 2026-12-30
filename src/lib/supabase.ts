import { createClient } from '@supabase/supabase-js'
import { secureStorage } from '../features/security/vault'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabaseConfigError = url && key
  ? null
  : 'Configuration manquante : créez le fichier .env.local (voir .env.example), puis relancez npm run dev.'

// Valeurs factices sans configuration : l'application affiche alors le message au lieu de planter.
const safeUrl = url || 'http://localhost:54321'

export const supabase = createClient(safeUrl, key || 'cle-manquante', { auth: { storage: secureStorage } })

/** Emplacement de la session sur le téléphone (clé par défaut du client). */
export const AUTH_STORAGE_KEY = `sb-${new URL(safeUrl).hostname.split('.')[0]}-auth-token`

export async function checkSupabase(signal: AbortSignal): Promise<boolean> {
  const response = await fetch(`${safeUrl}/auth/v1/health`, { headers: { apikey: key ?? '' }, signal })
  return response.ok
}
