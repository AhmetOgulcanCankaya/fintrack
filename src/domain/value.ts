import type { Currency, GoldPrices, Institution, Item, Rates } from '../db/types'

// Spec'teki hesaplama kuralları. Saf fonksiyonlar: veritabanına dokunmaz, kolay test edilir.

/** Bir para birimindeki tutarı EUR'ya çevirir: tutar ÷ (1 EUR karşılığı). */
export function toEur(amount: number, currency: Currency, rates: Rates): number {
  return currency === 'EUR' ? amount : amount / rates[currency]
}

/** EUR tutarını gösterim para birimine çevirir. */
export function fromEur(eur: number, currency: Currency, rates: Rates): number {
  return currency === 'EUR' ? eur : eur * rates[currency]
}

/** Kalemin EUR değeri. Altın = adet × alış fiyatı (TL) ÷ EUR/TRY. */
export function itemValueEur(item: Item, rates: Rates, gold: GoldPrices): number {
  if (item.kind === 'gold') return (item.quantity * gold[item.goldUnit]) / rates.TRY
  return toEur(item.amount, item.currency, rates)
}

/** Toplam: yalnızca hem kendisi hem kurumu "dahil" olan kalemler. */
export function totalEur(institutions: Institution[], items: Item[], rates: Rates, gold: GoldPrices): number {
  const included = new Set(institutions.filter((i) => i.included).map((i) => i.id))
  return items
    .filter((it) => it.included && included.has(it.institutionId))
    .reduce((s, it) => s + itemValueEur(it, rates, gold), 0)
}
