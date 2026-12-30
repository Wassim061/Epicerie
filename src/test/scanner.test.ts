import { describe, expect, it } from 'vitest'
import { createScanBuffer, scanKey } from '../lib/scanner'

const type = (keys: string[], gap: number) => {
  const read = createScanBuffer()
  return keys.map((k, i) => read(k, 1000 + i * gap)).at(-1)
}

describe('lecteur de codes-barres', () => {
  it('reconnaît une rafale', () => expect(type([...'6130001', 'Enter'], 10)).toBe('6130001'))
  it('ignore la frappe humaine', () => expect(type([...'6130001', 'Enter'], 150)).toBeNull())
  it('ignore un code trop court', () => expect(type([...'12', 'Enter'], 10)).toBeNull())
  it('lit les chiffres en AZERTY', () => expect(scanKey({ key: '&', code: 'Digit1', shiftKey: false })).toBe('1'))
})
