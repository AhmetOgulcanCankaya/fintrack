import { describe, expect, it } from 'vitest'
import { importAny } from '.'
import { totalEur } from '../domain/value'
import template from '../../public/fintrack-sablon.json?raw'

// Veri biçimi sayfası ve şablon elle yazılır; içe aktarıcıdan kopmasınlar diye şablonun yüklenebildiği denetlenir.
describe('fintrack-sablon.json', () => {
  it('içe aktarılır ve toplamı hesaplanır', () => {
    const { snapshot, warnings } = importAny(template)
    expect(warnings).toEqual([])
    expect(snapshot.items).toHaveLength(2)
    expect(snapshot.flows).toHaveLength(2)
    expect(totalEur(snapshot.institutions, snapshot.items, snapshot.settings!.rates, snapshot.settings!.metalPrices)).toBeGreaterThan(5000)
  })
})
