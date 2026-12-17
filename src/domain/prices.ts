import type { MetalPrices } from '../db/types'

// Maden fiyatları: GitHub Pages derlemesi günde 3 kez gold-api.com'dan çeker ve sitenin içine prices.json yazar
// (scripts/fetch-prices.ts). Tarayıcı yalnızca bu dosyayı okur; kullanıcının IP'si üçüncü bir servise gitmez.

/** prices.json: altın ve gümüş, USD/troy ons; date = fiyatın zamanı (ISO). */
export interface PublishedPrices { gold: number; silver: number; date: string; source: string }

/** Dışarıdan gelen veriyi doğrular. Saçma değerler (0, eksi, makul aralık dışı) reddedilir. */
export function parsePublished(raw: unknown): PublishedPrices {
  const o = raw as Partial<PublishedPrices> | null
  const ok = (n: unknown, lo: number, hi: number) => typeof n === 'number' && n > lo && n < hi
  if (!o || !ok(o.gold, 100, 100_000) || !ok(o.silver, 1, 10_000) || typeof o.date !== 'string' || !(Date.parse(o.date) > 0)) {
    throw new Error('bad prices')
  }
  return { gold: o.gold!, silver: o.silver!, date: new Date(o.date).toISOString(), source: String(o.source ?? '') }
}

export async function fetchPublished(signal?: AbortSignal): Promise<PublishedPrices> {
  const res = await fetch('./prices.json', { signal, cache: 'no-store' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return parsePublished(await res.json())
}

/** Yayımlanan fiyat kayıtlıdan (elle girilen dahil) yeniyse yeni fiyatlar, değilse null. */
export function newerMetalPrices(cur: MetalPrices, pub: PublishedPrices): MetalPrices | null {
  if (cur.date && Date.parse(cur.date) >= Date.parse(pub.date)) return null
  return { gold: pub.gold, silver: pub.silver, date: pub.date }
}
