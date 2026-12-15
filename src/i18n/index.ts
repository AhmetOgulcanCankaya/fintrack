import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import tr from './locales/tr.json'

export const LANGUAGES = ['tr', 'en'] as const
export type Language = (typeof LANGUAGES)[number]

// Dil seçimi sırası: önce kullanıcının daha önce seçtiği dil (localStorage),
// yoksa tarayıcının dili. "tr-TR" gibi bölgeli kodlar "tr"ye indirgenir.
// Desteklenmeyen bir dilse İngilizce gösterilir.
void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { tr: { translation: tr }, en: { translation: en } },
    supportedLngs: LANGUAGES,
    nonExplicitSupportedLngs: true,
    load: 'languageOnly',
    fallbackLng: 'en',
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'fintrack-lang',
      caches: ['localStorage'],
    },
    interpolation: { escapeValue: false }, // React zaten kaçış yapıyor
  })

// <html lang> özniteliğini güncel tut (ekran okuyucular ve tarayıcı çevirisi için).
const syncHtmlLang = (lng: string) => document.documentElement.setAttribute('lang', lng)
syncHtmlLang(i18n.resolvedLanguage ?? 'en')
i18n.on('languageChanged', syncHtmlLang)

export default i18n
