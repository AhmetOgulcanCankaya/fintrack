import { useTranslation } from 'react-i18next'

/** Seçili dile göre sayı biçimlendirici: tr'de 1.234,56, en'de 1,234.56. */
export function useNumberFormat() {
  const { i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'tr' ? 'tr-TR' : 'en-GB'
  return (n: number, d = 0) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: d, minimumFractionDigits: d }).format(n)
}
