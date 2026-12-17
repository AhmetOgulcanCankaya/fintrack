import { describe, expect, it } from 'vitest'
import { hasLegacyGold, migrateSnapshot } from './migrate'
import { sampleSnapshot } from '../domain/sample'
import type { Snapshot } from './repo'
import { itemValueEur } from '../domain/value'

/** v0.17 biçiminde bir yedek: bilezik, çeyrek, gram altın ve TL fiyatlar. */
function legacy(): Snapshot {
  const s = sampleSnapshot('tr')
  const base = { institutionId: 'inst-home', role: 'gold', owner: 'me', included: true, kind: 'gold', order: 0 }
  const items = [
    { ...base, id: 'bil', name: 'Bilezik', goldUnit: 'bilezik22', quantity: 20 },
    { ...base, id: 'cey', name: 'Çeyrek', goldUnit: 'ceyrek', quantity: 4 },
    { ...base, id: 'gr', name: 'Gram', goldUnit: 'gram24', quantity: 10 },
  ]
  const oldPrices = { tam: 0, yarim: 0, ceyrek: 0, gram24: 6000, bilezik22: 5500, date: '2026-12-01T00:00:00Z' }
  const closes = [{ ...s.closes[0], balances: { bil: 10, cey: 2, gr: 10 }, goldPrices: oldPrices, metalPrices: undefined }]
  delete (closes[0] as Record<string, unknown>).metalPrices
  return { ...s, items: items.concat(s.items.filter((i) => i.kind !== 'metal') as never), closes, settings: (({ metalPrices: _m, ...rest }) => ({ ...rest, goldPrices: oldPrices }))(s.settings!) } as unknown as Snapshot
}

describe('altın → maden göçü', () => {
  it('birimleri gram altına, TL fiyatı USD/ons fiyata çevirir; kapanış bakiyeleri de', () => {
    const old = legacy()
    expect(hasLegacyGold(old)).toBe(true)
    const m = migrateSnapshot(old)
    const q = (id: string) => (m.items.find((i) => i.id === id) as { quantity: number; metal: string; kind: string })
    expect(q('bil')).toMatchObject({ kind: 'metal', metal: 'gold', quantity: 18.32 })
    expect(q('cey').quantity).toBeCloseTo(4 * 1.754 * 0.916, 3)
    expect(q('gr').quantity).toBe(10)
    expect(m.closes[0].balances.bil).toBe(9.16)
    expect(m.closes[0].balances.cey).toBeCloseTo(2 * 1.754 * 0.916, 3)
    expect('goldPrices' in m.settings!).toBe(false)
    expect(hasLegacyGold(m)).toBe(false)
    // Değer korunur: 10 g × 6000 TL/g ÷ EUR/TRY (bilezik artık 0,916 × gram fiyatı)
    const r = m.settings!.rates
    expect(itemValueEur(m.items.find((i) => i.id === 'gr')!, r, m.settings!.metalPrices)).toBeCloseTo((10 * 6000) / r.TRY, 1)
  })
  it('yeni veride dokunmaz', () => {
    const s = sampleSnapshot('en')
    expect(migrateSnapshot(s)).toBe(s)
  })
})
