import { describe, expect, it } from 'vitest'
import { toCsv } from './csv'
import { sampleSnapshot } from './sample'

describe('CSV', () => {
  const d = sampleSnapshot('tr')
  const csv = toCsv(d)
  it('BOM, CRLF ve başlıkla başlar, tüm kayıtları içerir', () => {
    expect(csv.startsWith('\uFEFFrecord,institution,name,')).toBe(true)
    const lines = csv.trim().split('\r\n')
    expect(lines).toHaveLength(1 + d.items.length + d.flows.length + d.closes.length)
  })
  it('virgül, tırnak ve formül karakterlerini korur', () => {
    const x = { ...d, items: [{ ...d.items[0], name: 'A, "B"' }, { ...d.items[1], name: '=1+1' }], flows: [], closes: [] }
    const lines = toCsv(x).split('\r\n')
    expect(lines[1]).toContain('"A, ""B"""')
    expect(lines[2]).toContain(",'=1+1,")
  })
})
