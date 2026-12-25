import { useTranslation } from 'react-i18next'
import type { Settings } from '../db/types'
import { fromEur } from '../domain/value'

export const useLocale = () => (useTranslation().i18n.resolvedLanguage === 'tr' ? 'tr-TR' : 'en-GB')

/** Formdaki sayıyı seçili dile göre okur: tr'de "12.000,50", en'de "12,000.50". Boşsa NaN. */
export function parseAmount(v: FormDataEntryValue | null, locale: string): number {
  const s = String(v ?? '').replace(/\s/g, '')
  // tr'de virgülsüz tek nokta + 1-2 hane ondalıktır ("12.5"); 3 hane binliktir ("1.500")
  if (locale === 'tr-TR') return parseFloat(/^\d*\.\d{1,2}$/.test(s) ? s : s.replace(/\./g, '').replace(',', '.'))
  return parseFloat(s.replace(/,/g, ''))
}

/** Forma önceden yazılan sayı: gruplamasız ve tam hassasiyette, parseAmount aynen geri okur. */
export const toInput = (n: number, locale: string) =>
  new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 20 }).format(n)

/** Seçili dile göre sayı biçimlendirici: tr'de 1.234,56, en'de 1,234.56. */
export function useNumberFormat() {
  const locale = useLocale()
  return (n: number, d = 0) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: d, minimumFractionDigits: d }).format(n)
}

/** Kur gösterimi: anlamlı 6 basamak, böylece 0,000012 BTC de 50,5 TL de okunur. */
export function useRateFormat() {
  const f = new Intl.NumberFormat(useLocale(), { maximumSignificantDigits: 6 })
  return (n: number) => f.format(n)
}

/** EUR tutarını gösterim para biriminde, para işaretiyle yazar: 12.345 € veya ₺512.000. */
export function useMoney(s: Settings) {
  const locale = useLocale()
  const f = new Intl.NumberFormat(locale, { style: 'currency', currency: s.displayCurrency, maximumFractionDigits: 0, minimumFractionDigits: 0 })
  return (eur: number) => f.format(fromEur(eur, s.displayCurrency, s.rates))
}

/** Geçersiz alanı tarayıcının kendi hata iletisiyle gösterir (ekran okuyucu da okur); kullanıcı yazınca kalkar. */
export function flagInvalid(form: HTMLFormElement, name: string, msg: string) {
  const input = form.elements.namedItem(name) as HTMLInputElement
  input.setCustomValidity(msg)
  input.reportValidity()
  input.addEventListener('input', () => input.setCustomValidity(''), { once: true })
}

/** "2026-12" → "Aralık 2026" (seçili dilde). */
export function useMonthLabel() {
  const locale = useLocale()
  return (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
}
