import type { Snapshot } from '../db/repo'
import type { MonthlyClose, Settings } from '../db/types'
import { monthEndEur, totalEur } from './value'

/** "2026-12" biçiminde ay anahtarı (yerel saat). */
export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

/** Verilen ayın kapanışı: bugünkü bakiyeler ve kurlar dondurulur. */
export function buildClose(data: Snapshot, s: Settings, month: string, now = new Date()): MonthlyClose {
  return {
    month,
    balances: Object.fromEntries(data.items.map((i) => [i.id, i.kind === 'metal' ? i.quantity : i.amount])),
    rates: s.rates,
    metalPrices: s.metalPrices,
    remainingEur: monthEndEur(data.flows, s.rates),
    totalEur: totalEur(data.institutions, data.items, s.rates, s.metalPrices),
    closedAt: now.toISOString(),
  }
}

/**
 * Bitmiş ama kapanmamış son ay (geçen ay), yoksa null. Kullanıcı o ay başlamadan önce başladıysa sayılır;
 * yeni kullanıcıya geçmiş ay için hatırlatma gösterilmez.
 */
export function missedMonth(closes: MonthlyClose[], s: Settings, now = new Date()): string | null {
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const month = monthKey(prev)
  if (closes.some((c) => c.month === month)) return null
  const created = s.createdAt ? new Date(s.createdAt) : null
  return created && created < new Date(now.getFullYear(), now.getMonth(), 1) ? month : null
}

/** Kapanıştaki bakiyeleri verilen kur ve altın fiyatıyla değerler (bugünkü dahil/hariç durumuna göre). */
function valueAt(c: MonthlyClose, data: Snapshot, rates: MonthlyClose['rates'], metals: MonthlyClose['metalPrices']): number {
  const items = data.items.map((i) => (i.id in c.balances ? (i.kind === 'metal' ? { ...i, quantity: c.balances[i.id] } : { ...i, amount: c.balances[i.id] }) : null)).filter((i) => i !== null)
  return totalEur(data.institutions, items, rates, metals)
}

/** Kapanış toplamı: kayıtlıysa o, eski kapanışlarda bakiyeler ve o günün kurlarıyla yeniden hesaplanır. */
export function closeTotalEur(c: MonthlyClose, data: Snapshot): number {
  return c.totalEur ?? valueAt(c, data, c.rates, c.metalPrices)
}

/**
 * İki kapanış arasındaki değişimi ikiye böler: gerçek büyüme (son bakiyeler, ilk kapanışın kurlarıyla)
 * ve kur etkisi (aynı bakiyelerin kur ve altın fiyatı değişiminden gelen farkı). İkisinin toplamı toplam değişimdir.
 */
export function growthSplit(first: MonthlyClose, last: MonthlyClose, data: Snapshot) {
  const atOldRates = valueAt(last, data, first.rates, first.metalPrices)
  return { realEur: atOldRates - closeTotalEur(first, data), fxEur: closeTotalEur(last, data) - atOldRates }
}
