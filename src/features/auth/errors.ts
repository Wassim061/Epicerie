const MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou mot de passe incorrect.',
  user_already_exists: 'Un compte existe déjà avec cet e-mail.',
  email_exists: 'Un compte existe déjà avec cet e-mail.',
  weak_password: 'Mot de passe trop faible : utilisez au moins 8 caractères.',
  email_not_confirmed: "Confirmez d'abord votre adresse avec l'e-mail reçu.",
  email_address_invalid: 'Adresse e-mail refusée.',
  email_address_not_authorized: "Le serveur ne peut pas envoyer d'e-mail à cette adresse.",
  over_email_send_rate_limit: "Trop d'e-mails envoyés. Réessayez plus tard.",
  over_request_rate_limit: 'Trop de tentatives. Patientez quelques minutes.',
  signup_disabled: 'Les inscriptions sont désactivées.',
}

export function authErrorMessage(error: { code?: string | undefined; message: string }): string {
  const known = error.code && MESSAGES[error.code]
  if (known) return known
  if (/fetch|network/i.test(error.message)) return 'Serveur injoignable. Vérifiez Internet.'
  return `Erreur : ${error.message}`
}
