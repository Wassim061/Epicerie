import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''

function findConfigError(): string | null {
  if (!url || !key || url.includes('votre-projet') || key.includes('xxxx')) {
    return 'Supabase non configuré : remplissez le fichier .env.local.'
  }
  // Protection : seule une clé publique « publishable » est acceptée.
  if (!key.startsWith('sb_publishable_')) {
    return 'Clé refusée : utilisez la clé « publishable » (sb_publishable_...).'
  }
  if (!url.startsWith('https://')) return "L'URL Supabase doit commencer par https://"
  return null
}

export const supabaseConfigError = findConfigError()

/** Emplacement de la session sur le téléphone. */
export const AUTH_STORAGE_KEY = 'epicerie-auth'

export const supabase = supabaseConfigError
  ? null
  : createClient(url, key, { auth: { storageKey: AUTH_STORAGE_KEY } })

/** Vérifie que le projet Supabase répond et accepte la clé. */
export async function checkSupabase(signal: AbortSignal): Promise<boolean> {
  const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1/settings`, {
    headers: { apikey: key },
    signal,
  })
  return response.ok
}
