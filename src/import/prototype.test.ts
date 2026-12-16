import { describe, expect, it } from 'vitest'
import { COIN_FINE_GRAMS, totalEur } from '../domain/value'
import { convertPrototype, ImportError, parsePrototypeJson } from './prototype'
import sample from './__fixtures__/prototype-sample.json'

const text = JSON.stringify(sample)

/** Prototipteki calc() fonksiyonunun toplamı, aynı girdilerle elle hesaplanmış.
 *  Tek fark: çeyrek/yarım/tam fiyatı artık gram fiyatından türetiliyor. */
function prototypeTotal(v: typeof sample.values, excluded: Record<string, boolean>) {
  const c = (u: keyof typeof COIN_FINE_GRAMS) => v.pGram * COIN_FINE_GRAMS[u]
  const gold = v.gTam * c('tam') + v.gYarim * c('yarim') + v.gCeyrek * c('ceyrek') + v.gGram * v.pGram + v.gBil * 0.916 * v.pGram
  const ronPart = Math.max(v.ronFund - (v.btInv + v.btPL) * v.eurRon, 0)
  const groups: Record<string, number> = {
    ana: v.bankEur + v.ron / v.eurRon,
    tr: v.tryDep / v.eurTry,
    bt: v.btEur + v.btRon / v.eurRon + ronPart / v.eurRon + v.btInv + v.btPL,
    al: (v.polMe + v.polWife) / v.eurUsd + v.besTry / v.eurTry,
    es: v.wEur + v.wUsd / v.eurUsd + v.wTry / v.eurTry,
    au: gold / v.eurTry,
    trip: v.trip,
  }
  return Object.entries(groups).filter(([g]) => !excluded[g]).reduce((s, [, x]) => s + x, 0)
}

describe('prototip içe aktarma', () => {
  it('düğme çıktısını çözer', () => {
    expect(parsePrototypeJson(text).values.bankEur).toBe(10000)
  })

  it('ham finpano-v5 nesnesini de kabul eder', () => {
    expect(parsePrototypeJson(JSON.stringify(sample.values)).values.eurTry).toBe(50)
  })

  it('geçersiz girdiyi anlaşılır hatayla reddeder', () => {
    expect(() => parsePrototypeJson('{bozuk')).toThrow(ImportError)
    expect(() => parsePrototypeJson('{"foo":1}')).toThrow('notPrototype')
  })

  it('toplam, prototipin hesapladığı toplamla aynı çıkar', () => {
    const { snapshot } = convertPrototype(parsePrototypeJson(text))
    const s = snapshot.settings!
    const got = totalEur(snapshot.institutions, snapshot.items, s.rates, s.goldPrices)
    expect(got).toBeCloseTo(prototypeTotal(sample.values, sample.excluded), 1)
  })

  it('Dahil/Hariç seçimlerini ve plan adımlarını korur', () => {
    const { snapshot } = convertPrototype(parsePrototypeJson(text))
    const inst = Object.fromEntries(snapshot.institutions.map((i) => [i.id, i.included]))
    expect(inst['inst-es']).toBe(false)
    expect(inst['inst-trip']).toBe(false)
    expect(inst['inst-ana']).toBe(true)
    expect(snapshot.settings!.planSteps.map((p) => p.done)).toEqual([false, true])
  })

  it('kurları, altın fiyatlarını ve bekleyen aktarımı ayarlara taşır', () => {
    const s = convertPrototype(parsePrototypeJson(text)).snapshot.settings!
    expect(s.rates).toMatchObject({ TRY: 50, RON: 5, USD: 1.25, date: '2026-12-14', source: 'import' })
    expect(s.goldPrices.ceyrek).toBe(10000)
    expect(s.pendingTransferEur).toBe(3000)
    expect(s.emergencyMonths).toBe(6)
  })

  it('aylık akışları türleriyle oluşturur', () => {
    const { flows } = convertPrototype(parsePrototypeJson(text)).snapshot
    expect(flows.find((f) => f.kind === 'income')?.amount).toBe(4000)
    expect(flows.filter((f) => f.essential).map((f) => f.id)).toEqual(['flow-rent', 'flow-bills', 'flow-living'])
  })

  it('eksik alanları 0 kabul edip uyarır', () => {
    const { warnings } = convertPrototype({ source: 'finpano', values: { eurTry: 50, eurRon: 5, eurUsd: 1.2 } })
    expect(warnings.some((w) => w.key === 'missingField' && w.field === 'bankEur')).toBe(true)
    expect(warnings.some((w) => w.key === 'noIncome')).toBe(true)
  })

  it('kur yoksa içe aktarmaz', () => {
    expect(() => convertPrototype({ source: 'finpano', values: { bankEur: 1 } })).toThrow('missingRates')
  })
})

describe('importAny', async () => {
  const { importAny } = await import('./index')
  it('FinTrack yedeğini olduğu gibi geri yükler', () => {
    const { snapshot } = convertPrototype(parsePrototypeJson(text))
    const back = importAny(JSON.stringify(snapshot)).snapshot
    expect(back).toEqual(snapshot)
  })
  it('prototip çıktısını da tanır', () => {
    expect(importAny(text).snapshot.items.length).toBe(19)
  })
  it('bozuk yedeği reddeder', () => {
    expect(() => importAny('{"format":"fintrack","version":1}')).toThrow(ImportError)
    const noSettings = { format: 'fintrack', version: 1, institutions: [], items: [], flows: [], closes: [], settings: null }
    expect(() => importAny(JSON.stringify(noSettings))).toThrow(ImportError)
  })
})

describe('ziynet altını fiyatı', () => {
  it('çeyrek gram fiyatının ~1,607 katı, tam = 4 çeyrek', () => {
    expect(COIN_FINE_GRAMS.ceyrek).toBeCloseTo(1.6067, 3)
    expect(COIN_FINE_GRAMS.tam).toBeCloseTo(4 * COIN_FINE_GRAMS.ceyrek, 9)
  })
})
