import type { Snapshot } from './repo'

/** 22 ayar bileziğin saf altın oranı. Ziynet hesabıyla (COIN_FINE_GRAMS) aynı sayı. */
export const BILEZIK_TO_GRAM24 = 0.916

const round3 = (n: number) => Math.round(n * 1000) / 1000

/** Eski biçimdeki bir kayıtta "bilezik22" var mı? Kaldırılan birim tipte yok, o yüzden gevşek bakılır. */
export const hasLegacyGold = (s: Snapshot) => (s.items as { goldUnit?: string }[]).some((i) => i.goldUnit === 'bilezik22')

/**
 * Kaldırılan "bilezik (22 ayar)" birimini gram (24 ayar) altına çevirir: gram × 0,916.
 * Kalemler, eski kapanışlardaki bakiyeleri ve altın fiyat alanı birlikte düzeltilir. Değer, gram fiyatından hesaplanır.
 * Yedek içe aktarırken ve açılışta depodaki eski veride çağrılır; zaten temiz veride bir şey değiştirmez.
 */
export function migrateSnapshot(s: Snapshot): Snapshot {
  const legacy = new Set<string>()
  const items = s.items.map((it) => {
    if ((it as { goldUnit?: string }).goldUnit !== 'bilezik22' || it.kind !== 'gold') return it
    legacy.add(it.id)
    return { ...it, goldUnit: 'gram24' as const, quantity: round3(it.quantity * BILEZIK_TO_GRAM24) }
  })
  const dropPrice = <T extends object>(g: T): T => { const { bilezik22: _drop, ...rest } = g as T & { bilezik22?: number }; return rest as T }
  return {
    ...s,
    items,
    closes: s.closes.map((c) => ({
      ...c,
      goldPrices: dropPrice(c.goldPrices),
      balances: Object.fromEntries(Object.entries(c.balances).map(([id, v]) => [id, legacy.has(id) ? round3(v * BILEZIK_TO_GRAM24) : v])),
    })),
    settings: s.settings && { ...s.settings, goldPrices: dropPrice(s.settings.goldPrices) },
  }
}
