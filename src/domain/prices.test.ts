import { describe, expect, it } from 'vitest'
import { newerMetalPrices, parsePublished } from './prices'
import { sampleSnapshot } from './sample'

const pub = { gold: 3707.02, silver: 43.55, date: '2026-12-17T18:00:00Z', source: 'gold-api.com' }

describe('maden fiyatları', () => {
  it('geçerli dosyayı okur, saçma değerleri reddeder', () => {
    expect(parsePublished(pub).gold).toBe(3707.02)
    expect(() => parsePublished({ ...pub, gold: 0 })).toThrow()
    expect(() => parsePublished({ ...pub, silver: '43' })).toThrow()
    expect(() => parsePublished({ ...pub, date: 'dün' })).toThrow()
    expect(() => parsePublished(null)).toThrow()
  })
  it('yalnızca kayıtlıdan yeniyse günceller; daha sonra elle girilen korunur', () => {
    const p = parsePublished(pub)
    expect(newerMetalPrices({ gold: 0, silver: 0, date: '' }, p)?.gold).toBe(3707.02)
    expect(newerMetalPrices({ gold: 3600, silver: 40, date: '2026-12-17T06:00:00.000Z' }, p)?.silver).toBe(43.55)
    expect(newerMetalPrices({ gold: 3750, silver: 44, date: '2026-12-17T19:00:00.000Z' }, p)).toBeNull()
    expect(newerMetalPrices({ ...p }, p)).toBeNull()
  })
})

describe('örnek veri', () => {
  it('yer tutucu maden fiyatı yayımlanan fiyatla hemen değişir', () => {
    const s = sampleSnapshot('tr').settings!
    expect(newerMetalPrices(s.metalPrices, parsePublished(pub))?.gold).toBe(3707.02)
  })
})
