import type { SupabaseClient } from '@supabase/supabase-js'
import { supabaseAdmin } from '@/integrations/supabase/client.server'
import type { Database } from '@/integrations/supabase/types'

/** Vérifie que l'appelant est administrateur et que la cible ne l'est pas. */
export async function requireAdminOver(caller: SupabaseClient<Database>, callerId: string, targetId: string) {
  const { data: isAdmin } = await caller.rpc('has_role', { _user_id: callerId, _role: 'admin' })
  if (!isAdmin) throw new Error('Accès refusé')
  const { data: targetIsAdmin, error } = await caller.rpc('has_role', { _user_id: targetId, _role: 'admin' })
  if (error || targetIsAdmin) throw new Error('Compte administrateur protégé')
  return supabaseAdmin
}
