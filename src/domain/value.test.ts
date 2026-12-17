import { describe, expect, it } from 'vitest'
import type { Institution, Item, Rates } from '../db/types'
import { EMPTY_METALS } from './defaults'
import { toRates } from './rates'
import { sampleSnapshot } from './sample'
import { allCurrencies, daysSinceBackup, emergencyHeldEur, essentialEur, fromEur, groupEur, includedItems, investableEur, monthEndEur, toEur } from './value'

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
    expect(groupEur(inc, (i) => (i.kind === 'metal' ? i.metal : i.currency), rates, EMPTY_METALS))
      .toEqual([{ key: 'TRY', eur: 200 }, { key: 'EUR', eur: 100 }])
  })
})

describe('aylık akış, acil fon, örnek veri', () => {
  const s = sampleSnapshot('tr', rates, new Date('2026-12-15T12:00:00Z'))

  it('örnek veride her bölümde en az 2 satır var', () => {
    expect(s.institutions.length).toBeGreaterThanOrEqual(2)
    expect(s.closes).toHaveLength(2)
    expect(s.settings!.planSteps.length).toBeGreaterThanOrEqual(2)
    for (const k of ['cash', 'fund', 'policy', 'pension', 'metal'])
      expect(s.items.filter((i) => i.kind === k).length).toBeGreaterThanOrEqual(2)
    for (const k of ['income', 'fixed', 'premium', 'investment', 'spending'])
      expect(s.flows.filter((f) => f.kind === k).length).toBeGreaterThanOrEqual(2)
    expect(s.closes.map((c) => c.month)).toEqual(['2026-10', '2026-11'])
  })

  it('ay sonu kalan ve acil fon hedefi', () => {
    const flows = s.flows.filter((f) => ['salary', 'rent', 'living'].some((id) => f.id === `flow-${id}`))
    expect(monthEndEur(flows, rates)).toBe(4200 - 600 - 900)
    expect(essentialEur(s.flows, rates)).toBe(600 + 750 / 5 + 900)
    // Euro hesabı 9000 + lei 15000 / 5
    expect(emergencyHeldEur(s.institutions, s.items, rates, EMPTY_METALS)).toBe(9000 + 3000)
  })

  it('yedek hatırlatması son yedekten, yoksa başlangıçtan sayar', () => {
    const now = Date.parse('2026-12-31T00:00:00Z')
    expect(daysSinceBackup({ createdAt: '2026-12-01T00:00:00Z' }, now)).toBe(30)
    expect(daysSinceBackup({ createdAt: '2026-01-01T00:00:00Z', lastBackupAt: '2026-12-30T00:00:00Z' }, now)).toBe(1)
    expect(daysSinceBackup({}, now)).toBe(Infinity)
  })
})

describe('yatırıma ayrılabilir', () => {
  it('ay sonu kalan + acil fon fazlası; eksiler sıfırlanır', () => {
    expect(investableEur(1000, 12000, 10000)).toBe(3000)
    expect(investableEur(-50, 9000, 10000)).toBe(0)
    expect(investableEur(500, 9000, 10000)).toBe(500)
  })
})
