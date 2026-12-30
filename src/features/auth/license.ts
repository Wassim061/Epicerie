export interface Account { allowed: boolean; blocked: boolean; approved: boolean; trial_ends_at: string; now?: string; needs_phone?: boolean; purchase_requested?: boolean }
export interface License { account: Account; checkedAt: number; seen: number }

const DAY = 86_400_000

/** Hors ligne, on part de l'heure du serveur ; reculer l'horloge du téléphone ne rend pas de jours. */
export function evaluate({ account, checkedAt, seen }: License, device: number) {
  const elapsed = Math.max(0, device, seen) - checkedAt
  const now = (account.now ? Date.parse(account.now) : checkedAt) + Math.max(0, elapsed)
  const daysLeft = account.approved ? null : Math.max(0, Math.ceil((Date.parse(account.trial_ends_at) - now) / DAY))
  const state = account.blocked ? 'blocked' as const
    : daysLeft === 0 || (!account.allowed && !account.approved) ? 'expired' as const
    // Essai : horloge reculée. Licence achetée : 60 jours sans vérification.
    : (account.approved ? elapsed > 60 * DAY : device < seen - 600_000) ? 'verify' as const
    : 'ok' as const
  return { state, daysLeft }
}
