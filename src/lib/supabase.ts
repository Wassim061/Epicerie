import { supabase } from '@/integrations/supabase/client'

/** Emplacement de la session sur le téléphone (clé par défaut du client). */
export const AUTH_STORAGE_KEY = `sb-${new URL(import.meta.env['VITE_SUPABASE_URL'] as string).hostname.split('.')[0]}-auth-token`

export { supabase }
