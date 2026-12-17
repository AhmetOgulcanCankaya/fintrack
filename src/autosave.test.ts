import { describe, expect, it } from 'vitest'
import { fingerprint } from './autosave'
import type { Snapshot } from './db/repo'

const snap = (amount: number, exportedAt = 'a') => ({ exportedAt, items: [{ amount }] }) as unknown as Snapshot

describe('fingerprint', () => {
  it('yalnızca veri değişince değişir, dışa aktarma zamanı sayılmaz', () => {
    expect(fingerprint(snap(1, 'a'))).toBe(fingerprint(snap(1, 'b')))
    expect(fingerprint(snap(1))).not.toBe(fingerprint(snap(2)))
  })
})
