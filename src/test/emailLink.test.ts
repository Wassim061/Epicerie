import { describe, expect, it } from 'vitest'
import { openedByEmailLink } from '@/lib/emailLink'

describe('récupération d’un ancien magasin', () => {
  it('accepte une session ouverte par le lien reçu par e-mail', () => {
    expect(openedByEmailLink([{ method: 'otp', timestamp: 1 }])).toBe(true)
  })
  it('refuse une session ouverte par mot de passe', () => {
    expect(openedByEmailLink([{ method: 'password', timestamp: 1 }])).toBe(false)
    expect(openedByEmailLink(undefined)).toBe(false)
  })
})
