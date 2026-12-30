import { describe, expect, it } from 'vitest'
import { evaluate } from '../features/auth/license'

const DAY = 86_400_000, T = Date.parse('2027-01-01T00:00:00Z')
const trial = { allowed: true, blocked: false, approved: false, now: new Date(T).toISOString(), trial_ends_at: new Date(T + 15 * DAY).toISOString() }
const at = (device: number, seen = T, account = trial) => evaluate({ account, checkedAt: T, seen }, device)

describe('licence', () => {
  it('compte les jours', () => expect(at(T)).toEqual({ state: 'ok', daysLeft: 15 }))
  it('expire hors ligne', () => expect(at(T + 15 * DAY).state).toBe('expired'))
  it('ne rend pas de jours si l’horloge recule', () => expect(at(T, T + 10 * DAY)).toEqual({ state: 'verify', daysLeft: 5 }))
  it('ignore une horloge de téléphone fausse au départ', () => expect(evaluate({ account: trial, checkedAt: 0, seen: 0 }, 0).daysLeft).toBe(15))
  it('laisse une licence achetée travailler 60 jours hors ligne', () => {
    const paid = { ...trial, approved: true }
    expect([at(T + 59 * DAY, T, paid).state, at(T + 61 * DAY, T, paid).state]).toEqual(['ok', 'verify'])
  })
})
