import { describe, expect, it } from 'vitest'
import { normalizeCountry } from './country'

describe('ülke kodu', () => {
  it('iki harfi büyük harfe çevirir', () => {
    expect(normalizeCountry(' ro ')).toBe('RO')
    expect(normalizeCountry('TR')).toBe('TR')
  })
  it('rakam, uzun, kısa, sembol ve boş değeri boşaltır', () => {
    for (const v of ['123123231', '12', 'T', 'TUR', '<b>', 'T1', '', null, undefined, 42]) expect(normalizeCountry(v)).toBe('')
  })
})
