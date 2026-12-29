const EMAIL_METHODS = ['otp', 'magiclink', 'recovery', 'email/signup']

/** Vrai si la session a été ouverte par un lien reçu par e-mail (et non par un mot de passe). */
export function openedByEmailLink(amr: unknown): boolean {
  return Array.isArray(amr) && amr.some((entry) => {
    const method: unknown = typeof entry === 'object' && entry !== null ? (entry as { method?: unknown }).method : entry
    return typeof method === 'string' && EMAIL_METHODS.includes(method)
  })
}
