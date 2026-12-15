import 'i18next'
import type tr from './locales/tr.json'

// Çeviri anahtarlarını TypeScript'e tanıtır: t('olmayan.anahtar') derleme hatası verir.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: { translation: typeof tr }
  }
}
