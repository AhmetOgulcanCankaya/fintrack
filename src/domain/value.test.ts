import { describe, expect, it } from 'vitest'
import type { Institution, Item, Rates } from '../db/types'
import { EMPTY_GOLD } from './defaults'
import { toRates } from './rates'
import { allCurrencies, fromEur, groupEur, includedItems, toEur } from './value'

const rates: Rates = { TRY: 50, RON: 5, USD: 1.1, custom: { CHF: { rate: 0.9, ecb: true }, BTC: { rate: 0.00001, ecb: false } }, date: '2026-12-15', source: 'ecb' }

describe('para birimleri', () => {
  it('özel birimlerle çevirir', () => {
    expect(toEur(90, 'CHF', rates)).toBeCloseTo(100)
    expect(fromEur(100, 'TRY', rates)).toBe(5000)
    expect(toEur(5, 'EUR', rates)).toBe(5)
    expect(Number.isNaN(toEur(1, 'XXX', rates))).toBe(true)
    expect(allCurrencies(rates)).toEqual(['EUR', 'TRY', 'RON', 'USD', 'CHF', 'BTC'])
  })

  it("ECB'de olan özel birimi günceller, olmayanı korur", () => {
    const r = toRates({ date: '2026-12-16', rates: { TRY: 51, RON: 5.1, USD: 1.2, CHF: 0.95 } }, rates.custom)
    expect(r.custom).toEqual({ CHF: { rate: 0.95, ecb: true }, BTC: { rate: 0.00001, ecb: false } })
    expect(r.source).toBe('ecb')
  })
})

describe('dağılım', () => {
  const inst = (id: string, included = true): Institution => ({ id, name: id, country: 'TR', included, order: 0 })
  const cash = (id: string, institutionId: string, currency: string, amount: number, included = true): Item =>
    ({ id, institutionId, name: id, role: 'invested', included, owner: 'me', order: 0, kind: 'cash', currency, amount })

  it('yalnızca dahil kalemleri gruplar', () => {
    const insts = [inst('a'), inst('b', false)]
    const items = [cash('1', 'a', 'EUR', 100), cash('2', 'a', 'TRY', 10000), cash('3', 'a', 'EUR', 50, false), cash('4', 'b', 'EUR', 999)]
    const inc = includedItems(insts, items)
    expect(inc.map((i) => i.id)).toEqual(['1', '2'])
    expect(groupEur(inc, (i) => (i.kind === 'gold' ? 'gold' : i.currency), rates, EMPTY_GOLD))
      .toEqual([{ key: 'TRY', eur: 200 }, { key: 'EUR', eur: 100 }])
  })
})
