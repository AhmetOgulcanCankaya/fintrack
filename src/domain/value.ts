import { CURRENCIES, type Currency, type MetalPrices, type Institution, type Item, type MonthlyFlow, type Rates } from '../db/types'

// Spec'teki hesaplama kuralları. Saf fonksiyonlar: veritabanına dokunmaz, kolay test edilir.

/** Kullanılabilir tüm birimler: dört temel birim + kullanıcının ekledikleri. */
export const allCurrencies = (rates: Rates): Currency[] => [...CURRENCIES, ...Object.keys(rates.custom ?? {})]

/** 1 EUR kaç birim eder. Bilinmeyen birimde NaN (toplamı bozar, gözden kaçmaz). */
export function rateOf(currency: Currency, rates: Rates): number {
  if (currency === 'EUR') return 1
  if (currency === 'TRY' || currency === 'RON' || currency === 'USD') return rates[currency]
  return rates.custom?.[currency]?.rate ?? NaN
}

/** Bir para birimindeki tutarı EUR'ya çevirir: tutar ÷ (1 EUR karşılığı). */
export const toEur = (amount: number, currency: Currency, rates: Rates) => amount / rateOf(currency, rates)

/** EUR tutarını gösterim para birimine çevirir. */
export const fromEur = (eur: number, currency: Currency, rates: Rates) => eur * rateOf(currency, rates)

/** Dahil olan kalemler: hem kendisi hem kurumu "dahil". */
export function includedItems(institutions: Institution[], items: Item[]): Item[] {
  const included = new Set(institutions.filter((i) => i.included).map((i) => i.id))
  return items.filter((it) => it.included && included.has(it.institutionId))
}

/** Dahil kalemlerin EUR toplamını bir anahtara göre gruplar (para birimi, rol...). Büyükten küçüğe. */
export function groupEur(items: Item[], key: (i: Item) => string, rates: Rates, metals: MetalPrices) {
  const m = new Map<string, number>()
  for (const it of items) m.set(key(it), (m.get(key(it)) ?? 0) + itemValueEur(it, rates, metals))
  return [...m].map(([k, eur]) => ({ key: k, eur })).sort((a, b) => b.eur - a.eur)
}

/** 1 troy ons = 31,1035 gram. Madenler dünyada USD/ons fiyatlanır. */
export const TROY_OZ_GRAMS = 31.1035

/** Kalemin EUR değeri. Maden = gram ÷ 31,1035 × USD/ons fiyat ÷ (USD/EUR kuru). */
export function itemValueEur(item: Item, rates: Rates, metals: MetalPrices): number {
  if (item.kind === 'metal') return ((item.quantity / TROY_OZ_GRAMS) * metals[item.metal]) / rates.USD
  return toEur(item.amount, item.currency, rates)
}

/** Toplam: yalnızca hem kendisi hem kurumu "dahil" olan kalemler. */
export function totalEur(institutions: Institution[], items: Item[], rates: Rates, metals: MetalPrices): number {
  return includedItems(institutions, items).reduce((s, it) => s + itemValueEur(it, rates, metals), 0)
}

const flowEur = (f: MonthlyFlow, rates: Rates) => toEur(f.amount, f.currency, rates)

/** Ay sonu kalan, EUR: gelirler − (sabit giderler + primler + yatırım talimatları + harcama bütçesi). */
export const monthEndEur = (flows: MonthlyFlow[], rates: Rates) =>
  flows.reduce((s, f) => s + (f.kind === 'income' ? 1 : -1) * flowEur(f, rates), 0)

/** Zorunlu aylık gider, EUR: acil fon hedefinin tabanı. */
export const essentialEur = (flows: MonthlyFlow[], rates: Rates) =>
  flows.filter((f) => f.essential && f.kind !== 'income').reduce((s, f) => s + flowEur(f, rates), 0)

/** Acil fonda duran, EUR: dahil olan ve rolü "güvenlik fonu" olan kalemler. */
export const emergencyHeldEur = (institutions: Institution[], items: Item[], rates: Rates, metals: MetalPrices) =>
  includedItems(institutions, items).filter((i) => i.role === 'emergency').reduce((s, i) => s + itemValueEur(i, rates, metals), 0)

/** Yedek hatırlatması: son yedekten (yoksa başlangıçtan) bu yana gün. Hiç tarih yoksa Infinity. */
export function daysSinceBackup(s: { lastBackupAt?: string; createdAt?: string }, now = Date.now()): number {
  const since = s.lastBackupAt ?? s.createdAt
  return since ? (now - Date.parse(since)) / 86_400_000 : Infinity
}

/**
 * Yatırıma ayrılabilir, EUR: ay sonu kalan (gelir − sabit gider, prim, mevcut yatırım talimatları ve harcama bütçesi)
 * + acil fon fazlası. Eksi kalanlar sıfırlanır; açık hedefi dolduracak tutar ayrıca gösterilir.
 */
export const investableEur = (remainingEur: number, heldEur: number, targetEur: number) =>
  Math.max(remainingEur, 0) + Math.max(heldEur - targetEur, 0)
