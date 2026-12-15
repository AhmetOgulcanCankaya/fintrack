import type { Rates } from '../db/types'

// Frankfurter: ECB referans kurlarını sunan ücretsiz, anahtarsız servis.
// Tarayıcı doğrudan çağırır; hiçbir kullanıcı verisi gönderilmez.
const URL = 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=TRY,RON,USD'

export async function fetchEcbRates(signal?: AbortSignal): Promise<Rates> {
  const res = await fetch(URL, { signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const j = (await res.json()) as { date: string; rates: Record<string, number> }
  const { TRY, RON, USD } = j.rates
  if (!(TRY > 0 && RON > 0 && USD > 0)) throw new Error('bad rates')
  return { TRY, RON, USD, date: j.date, source: 'ecb' }
}
