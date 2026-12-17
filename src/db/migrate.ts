import type { Snapshot } from './repo'

// Eski sürümlerden kalan altın kayıtlarını yeni maden modeline çevirir. İki geçiş, sırayla:
// 1) bilezik (22 ayar) → gram altın (× 0,916); 2) altın birimleri (tam/yarım/çeyrek/gram) → gram altın,
//    TL fiyatlar → USD/ons fiyat. Yeni verilerde hiçbir şey değiştirmez.

/** 22 ayar bileziğin saf altın oranı. */
export const BILEZIK_TO_GRAM24 = 0.916
/** Eski ziynet birimlerinin saf (24 ayar) altın gramı: standart ağırlık × 0,916. */
const COIN_GRAMS: Record<string, number> = {
  ceyrek: 1.754 * 0.916, yarim: 3.508 * 0.916, tam: 7.016 * 0.916, gram24: 1, bilezik22: BILEZIK_TO_GRAM24,
}
const TROY_OZ_GRAMS = 31.1035

const round3 = (n: number) => Math.round(n * 1000) / 1000
/** Gram miktarı: değer kaymasın diye 6 basamak (ekranda 2 basamak gösterilir). */
const round6 = (n: number) => Math.round(n * 1e6) / 1e6

type Loose = Record<string, unknown>

/** Eski altın kalemi veya eski fiyat alanı var mı? */
export const hasLegacyGold = (s: Snapshot) =>
  (s.items as unknown as Loose[]).some((i) => i.kind === 'gold') ||
  !!(s.settings as unknown as Loose | null)?.goldPrices ||
  s.closes.some((c) => 'goldPrices' in c)

/** Eski TL/gram (24 ayar) fiyatını USD/ons'a çevirir: kurlar "1 EUR = x birim". */
function usdPerOunce(gramTry: number, rates: { TRY: number; USD: number }) {
  return gramTry > 0 && rates.TRY > 0 ? round3((gramTry / rates.TRY) * rates.USD * TROY_OZ_GRAMS) : 0
}

function convertPrices(old: Loose | undefined, rates: { TRY: number; USD: number }) {
  return { gold: usdPerOunce(Number(old?.gram24 ?? 0), rates), silver: 0, date: String(old?.date ?? '') }
}

export function migrateSnapshot(s: Snapshot): Snapshot {
  if (!hasLegacyGold(s)) return s
  const factor = new Map<string, number>() // kalem kimliği → gram çarpanı (kapanış bakiyeleri için)
  const items = (s.items as unknown as Loose[]).map((it) => {
    if (it.kind !== 'gold') return it
    const f = COIN_GRAMS[String(it.goldUnit)] ?? 1
    factor.set(String(it.id), f)
    const { goldUnit: _u, ...rest } = it
    return { ...rest, kind: 'metal', metal: 'gold', quantity: round6(Number(it.quantity) * f) }
  })
  const closes = (s.closes as unknown as Loose[]).map((c) => {
    const { goldPrices, ...rest } = c
    return {
      ...rest,
      metalPrices: 'metalPrices' in c ? c.metalPrices : convertPrices(goldPrices as Loose, c.rates as { TRY: number; USD: number }),
      balances: Object.fromEntries(Object.entries(c.balances as Record<string, number>).map(([id, v]) => [id, round6(v * (factor.get(id) ?? 1))])),
    }
  })
  let settings = s.settings as unknown as Loose | null
  if (settings) {
    const { goldPrices, ...rest } = settings
    settings = { ...rest, metalPrices: 'metalPrices' in settings ? settings.metalPrices : convertPrices(goldPrices as Loose, settings.rates as { TRY: number; USD: number }) }
  }
  return { ...s, items, closes, settings } as unknown as Snapshot
}
