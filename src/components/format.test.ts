import { describe, expect, it } from 'vitest'
import { parseAmount, toInput } from './format'

describe('parseAmount', () => {
  it('Türkçe yazımı okur', () => {
    expect(parseAmount('1.500', 'tr-TR')).toBe(1500)
    expect(parseAmount('12.000,50', 'tr-TR')).toBe(12000.5)
    expect(parseAmount('50,5', 'tr-TR')).toBe(50.5)
    expect(parseAmount(' 85 000 ', 'tr-TR')).toBe(85000)
    expect(parseAmount('12.5', 'tr-TR')).toBe(12.5)
    expect(parseAmount('0.75', 'tr-TR')).toBe(0.75)
    expect(parseAmount('1.500', 'tr-TR')).toBe(1500)
  })

  it('İngilizce yazımı okur', () => {
    expect(parseAmount('1,500', 'en-GB')).toBe(1500)
    expect(parseAmount('12,000.50', 'en-GB')).toBe(12000.5)
    expect(parseAmount('1.045', 'en-GB')).toBe(1.045)
  })

  it('boş ya da sayı olmayan girdide NaN', () => {
    expect(parseAmount('', 'tr-TR')).toBeNaN()
    expect(parseAmount(null, 'en-GB')).toBeNaN()
  })

  it('forma yazılan değer aynen geri okunur', () => {
    for (const locale of ['tr-TR', 'en-GB'])
      for (const n of [50.5145, 1.045, 0.00001, 6123.45, 1 / 3])
        expect(parseAmount(toInput(n, locale), locale)).toBe(n)
  })
})
