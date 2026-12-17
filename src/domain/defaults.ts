import type { Snapshot } from '../db/repo'
import type { MetalPrices, Rates, Settings } from '../db/types'

// Boş başlayan kullanıcı için başlangıç ayarları. Kurlar açılışta ECB'den güncellenir;
// buradaki sayılar yalnızca internet yoksa kullanılan yedek değerlerdir.
export const FALLBACK_RATES: Rates = { TRY: 55, RON: 5.35, USD: 1.07, date: '2026-12-15', source: 'manual' }

export const EMPTY_METALS: MetalPrices = { gold: 0, silver: 0, date: '' }

export function defaultSettings(rates: Rates = FALLBACK_RATES): Settings {
  return {
    displayCurrency: 'EUR',
    rates,
    metalPrices: EMPTY_METALS,
    emergencyMonths: 6,
    pendingTransferEur: 0,
    planSteps: [],
    createdAt: new Date().toISOString(),
  }
}

export function emptySnapshot(settings: Settings | null = null): Snapshot {
  return {
    format: 'fintrack', version: 1, exportedAt: new Date().toISOString(),
    institutions: [], items: [], flows: [], closes: [], settings,
  }
}

/** Kısa, çakışmayan kimlik. */
export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`
