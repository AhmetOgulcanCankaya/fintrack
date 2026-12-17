import { beforeEach, describe, expect, it } from 'vitest'
import { convertPrototype, parsePrototypeJson } from '../import/prototype'
import sample from '../import/__fixtures__/prototype-sample.json'
import { openFinTrackDB, type DB } from './db'
import * as repo from './repo'

// Her test kendi adında, boş bir veritabanı açar (fake-indexeddb ile, bellekte).
let db: DB
let n = 0
beforeEach(async () => {
  db = await openFinTrackDB(`test-${n++}`)
})

const snapshot = () => convertPrototype(parsePrototypeJson(JSON.stringify(sample))).snapshot

describe('IndexedDB veri katmanı', () => {
  it('başta boştur', async () => {
    expect(await repo.isEmpty(db)).toBe(true)
    expect(await repo.getSettings(db)).toBeNull()
  })

  it('replaceAll + exportSnapshot gidiş-dönüşte veriyi korur', async () => {
    const s = snapshot()
    await repo.replaceAll(db, s)
    const back = await repo.exportSnapshot(db)
    expect(back.institutions).toEqual(s.institutions)
    expect(back.items).toEqual(s.items)
    expect(back.flows).toEqual(s.flows)
    expect(back.settings).toEqual(s.settings)
  })

  it('replaceAll eski veriyi tamamen siler', async () => {
    await repo.putInstitution(db, { id: 'eski', name: 'Eski', country: 'TR', included: true, order: 0 })
    await repo.replaceAll(db, snapshot())
    expect((await repo.listInstitutions(db)).some((i) => i.id === 'eski')).toBe(false)
  })

  it('kalemleri kuruma göre listeler (index)', async () => {
    await repo.replaceAll(db, snapshot())
    const gold = await repo.listItemsByInstitution(db, 'inst-au')
    expect(gold.map((i) => i.kind)).toEqual(['metal', 'metal', 'metal', 'metal', 'metal'])
  })

  it('kurum silinince kalemleri de silinir', async () => {
    await repo.replaceAll(db, snapshot())
    await repo.deleteInstitution(db, 'inst-bt')
    expect(await repo.listItemsByInstitution(db, 'inst-bt')).toEqual([])
    expect((await repo.listInstitutions(db)).length).toBe(6)
  })

  it('aynı ayı yeniden kapatmak eskisinin üzerine yazar', async () => {
    const s = snapshot().settings!
    const close = { month: '2026-12', balances: {}, rates: s.rates, metalPrices: s.metalPrices, remainingEur: 100, closedAt: '2026-12-31T20:00:00Z' }
    await repo.putClose(db, close)
    await repo.putClose(db, { ...close, remainingEur: 999 })
    const all = await repo.listCloses(db)
    expect(all).toHaveLength(1)
    expect(all[0].remainingEur).toBe(999)
  })
})

describe('örnek veri', () => {
  it('kaydedilip geri okununca "değişmedi" sayılır, bir tutar değişince "değişti"', async () => {
    const { sampleModified, sampleSnapshot } = await import('../domain/sample')
    await repo.replaceAll(db, sampleSnapshot('tr'))
    const back = await repo.exportSnapshot(db)
    expect(back.settings?.sample).toBe('tr')
    expect(sampleModified(back)).toBe(false)
    expect(sampleModified({ ...back, settings: { ...back.settings!, displayCurrency: 'TRY', metalPrices: { gold: 3700, silver: 43, date: '2026-12-18' } } })).toBe(false)
    const item = back.items[0]
    expect(sampleModified({ ...back, items: [{ ...item, name: item.name + ' (düzenlendi)' }, ...back.items.slice(1)] })).toBe(true)
  })
})
