import { describe, expect, it } from 'vitest'
import { sampleSnapshot } from './sample'
import { buildClose, growthSplit, missedMonth, monthKey } from './close'

const data = sampleSnapshot('en')
const s = data.settings!

describe('aylık kapanış', () => {
  it('bakiyeleri ve toplamı dondurur', () => {
    const c = buildClose(data, s, '2026-12', new Date('2026-12-31'))
    expect(Object.keys(c.balances)).toHaveLength(data.items.length)
    expect(c.totalEur).toBeGreaterThan(0)
    expect(monthKey(new Date(2026, 0, 5))).toBe('2026-01')
  })
  it('geçen ay kapanmadıysa hatırlatır, kapandıysa veya yeni kullanıcıysa sussun', () => {
    const now = new Date(2026, 11, 16)
    const old = { ...s, createdAt: '2026-01-01T00:00:00Z' }
    expect(missedMonth([], old, now)).toBe('2026-11')
    expect(missedMonth([{ ...buildClose(data, s, '2026-11') }], old, now)).toBeNull()
    expect(missedMonth([], { ...s, createdAt: '2026-12-10T00:00:00Z' }, now)).toBeNull()
  })
  it('değişimi gerçek büyüme ve kur etkisine böler, toplamları tutar', () => {
    const first = buildClose(data, s, '2026-10')
    const weakTry = { ...s, rates: { ...s.rates, TRY: s.rates.TRY * 1.1 } }
    const last = buildClose({ ...data, items: data.items.map((i) => (i.kind === 'cash' && i.currency === 'EUR' ? { ...i, amount: i.amount + 1000 } : i)) }, weakTry, '2026-11')
    const { realEur, fxEur } = growthSplit(first, last, data)
    expect(realEur).toBeCloseTo(1000, 5)
    expect(fxEur).toBeLessThan(0)
    expect(realEur + fxEur).toBeCloseTo(last.totalEur! - first.totalEur!, 5)
  })
})
