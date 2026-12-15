import type { Currency, GoldPrices, GoldUnit, Institution, Item, Rates } from '../db/types'

// Spec'teki hesaplama kuralları. Saf fonksiyonlar: veritabanına dokunmaz, kolay test edilir.

/** Bir para birimindeki tutarı EUR'ya çevirir: tutar ÷ (1 EUR karşılığı). */
export function toEur(amount: number, currency: Currency, rates: Rates): number {
  return currency === 'EUR' ? amount : amount / rates[currency]
}

/** EUR tutarını gösterim para birimine çevirir. */
export function fromEur(eur: number, currency: Currency, rates: Rates): number {
  return currency === 'EUR' ? eur : eur * rates[currency]
}

/** Ziynet altınlarındaki saf (24 ayar) altın, gram: standart ağırlık × 22 ayar (0,916). */
export const COIN_FINE_GRAMS = { ceyrek: 1.754 * 0.916, yarim: 3.508 * 0.916, tam: 7.016 * 0.916 } as const

/** Ziynet altını fiyatı gram (24 ayar) fiyatından türetilir; işçilik payı yok, bu yüzden yaklaşık. */
export const isDerivedGold = (u: GoldUnit): u is keyof typeof COIN_FINE_GRAMS => u in COIN_FINE_GRAMS

/** Birim başına TL alış fiyatı. */
export function goldUnitPrice(unit: GoldUnit, gold: GoldPrices): number {
  return isDerivedGold(unit) ? gold.gram24 * COIN_FINE_GRAMS[unit] : gold[unit]
}

/** Kalemin EUR değeri. Altın = adet × alış fiyatı (TL) ÷ EUR/TRY. */
export function itemValueEur(item: Item, rates: Rates, gold: GoldPrices): number {
  if (item.kind === 'gold') return (item.quantity * goldUnitPrice(item.goldUnit, gold)) / rates.TRY
  return toEur(item.amount, item.currency, rates)
}

/** Toplam: yalnızca hem kendisi hem kurumu "dahil" olan kalemler. */
export function totalEur(institutions: Institution[], items: Item[], rates: Rates, gold: GoldPrices): number {
  const included = new Set(institutions.filter((i) => i.included).map((i) => i.id))
  return items
    .filter((it) => it.included && included.has(it.institutionId))
    .reduce((s, it) => s + itemValueEur(it, rates, gold), 0)
}
