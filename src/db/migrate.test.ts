import { describe, expect, it } from 'vitest'
import { migrateSnapshot, hasLegacyGold } from './migrate'
import { sampleSnapshot } from '../domain/sample'
import type { Snapshot } from './repo'

describe('bilezik göçü', () => {
  it('bilezik gramını 24 ayar grama çevirir, bakiyeleri ve fiyatı da düzeltir', () => {
    const s = sampleSnapshot('tr') as Snapshot
    const gram = s.items.find((i) => i.kind === 'gold' && i.goldUnit === 'gram24')!
    const old = { ...s, items: [...s.items, { ...gram, id: 'bil', goldUnit: 'bilezik22', quantity: 20 }] } as unknown as Snapshot
    old.closes = [{ ...old.closes[0], balances: { ...old.closes[0].balances, bil: 10 } }]
    ;(old.settings!.goldPrices as Record<string, number>).bilezik22 = 5500
    expect(hasLegacyGold(old)).toBe(true)
    const m = migrateSnapshot(old)
    const bil = m.items.find((i) => i.id === 'bil')!
    expect(bil.kind === 'gold' && bil.goldUnit).toBe('gram24')
    expect(bil.kind === 'gold' && bil.quantity).toBe(18.32)
    expect(m.closes[0].balances.bil).toBe(9.16)
    expect('bilezik22' in m.settings!.goldPrices).toBe(false)
    expect(hasLegacyGold(m)).toBe(false)
  })
})
