import type { Rates } from '../db/types'

// Frankfurter: ECB referans kurlarını sunan ücretsiz, anahtarsız servis.
// Tarayıcı doğrudan çağırır; hiçbir kullanıcı verisi gönderilmez.
// Sembol filtresi yok: ECB'nin yayımladığı ~30 birimin hepsi gelir, özel birimler de buradan bulunur.
const URL = 'https://api.frankfurter.dev/v1/latest?base=EUR'

/** ECB'nin bugünkü tüm kurları: kod → 1 EUR karşılığı. */
export async function fetchEcbAll(signal?: AbortSignal): Promise<{ date: string; rates: Record<string, number> }> {
  const res = await fetch(URL, { signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as { date: string; rates: Record<string, number> }
}

/** ECB kurlarını Rates'e çevirir. ECB'de olan özel birimler güncellenir, olmayanlar (elle girilen) korunur. */
export function toRates(ecb: { date: string; rates: Record<string, number> }, custom?: Rates['custom']): Rates {
  const { TRY, RON, USD } = ecb.rates
  if (!(TRY > 0 && RON > 0 && USD > 0)) throw new Error('bad rates')
  const r: Rates = { TRY, RON, USD, date: ecb.date, source: 'ecb' }
  if (custom) {
    r.custom = Object.fromEntries(Object.entries(custom).map(([c, v]) =>
      [c, ecb.rates[c] > 0 ? { rate: ecb.rates[c], ecb: true } : { rate: v.rate, ecb: false }]))
  }
  return r
}

export const fetchEcbRates = async (signal?: AbortSignal, custom?: Rates['custom']) =>
  toRates(await fetchEcbAll(signal), custom)
