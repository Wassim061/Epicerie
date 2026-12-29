import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { openedByEmailLink } from './emailLink'

const password = z.string().min(8).max(72)

/** Administrateur : donne un mot de passe provisoire à un magasin et déconnecte ses appareils. */
export const adminResetPassword = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; password: string }) => z.object({ userId: z.uuid(), password }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireAdminOver } = await import('./accounts.server')
    const admin = await requireAdminOver(context.supabase, context.userId, data.userId)
    const { error } = await admin.auth.admin.updateUserById(data.userId, { password: data.password })
    if (error) return { error: error.message }
    return { error: null }
  })

/** Administrateur : supprime un compte avec son magasin et toutes ses données. */
export const adminDeleteAccount = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string }) => z.object({ userId: z.uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireAdminOver } = await import('./accounts.server')
    const admin = await requireAdminOver(context.supabase, context.userId, data.userId)
    const { error } = await admin.auth.admin.deleteUser(data.userId)
    if (error) return { error: error.message }
    return { error: null }
  })

/** Ancien utilisateur : choisit son mot de passe et retrouve son magasin, après le lien reçu par e-mail. */
export const recoverLegacyStore = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { password: string }) => z.object({ password }).parse(d))
  .handler(async ({ data, context }) => {
    if (!openedByEmailLink(context.claims['amr'])) return { error: 'Ouvrez d’abord le lien reçu par e-mail.' }
    const { data: account } = await context.supabase.rpc('my_account')
    if (!(account as { legacy_pending?: boolean } | null)?.legacy_pending) return { error: 'Aucun magasin à récupérer.' }
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    // Le mot de passe d'abord : un ancien mot de passe posé par un tiers n'ouvre plus rien.
    const changed = await supabaseAdmin.auth.admin.updateUserById(context.userId, { password: data.password })
    if (changed.error) return { error: changed.error.message }
    const claimed = await supabaseAdmin.rpc('claim_legacy_account', { p_user: context.userId })
    if (claimed.error) {
      console.error(claimed.error)
      return { error: 'Récupération impossible. Contactez l’administrateur.' }
    }
    return { error: null }
  })
