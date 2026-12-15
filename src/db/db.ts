import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Institution, Item, MonthlyClose, MonthlyFlow, Settings } from './types'

// IndexedDB, tarayıcının içindeki anahtar-değer veritabanı. `idb` kütüphanesi
// onun callback tabanlı API'sini Promise'e çevirir ve bu şemayla tip güvenliği verir.
interface FinTrackDB extends DBSchema {
  institutions: { key: string; value: Institution }
  items: { key: string; value: Item; indexes: { byInstitution: string } }
  flows: { key: string; value: MonthlyFlow }
  closes: { key: string; value: MonthlyClose }
  /** Tek kayıt: anahtarı her zaman "app". */
  settings: { key: string; value: Settings }
}

export type DB = IDBPDatabase<FinTrackDB>
export type StoreName = 'institutions' | 'items' | 'flows' | 'closes' | 'settings'

export const DB_NAME = 'fintrack'
// Şema değiştiğinde bu sayı artar ve aşağıdaki upgrade içine yeni bir adım eklenir.
export const DB_VERSION = 1

export function openFinTrackDB(name = DB_NAME): Promise<DB> {
  return openDB<FinTrackDB>(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      // Her sürüm adımı yalnızca bir kez çalışır; eski kullanıcılar sırayla yükseltilir.
      if (oldVersion < 1) {
        db.createObjectStore('institutions', { keyPath: 'id' })
        const items = db.createObjectStore('items', { keyPath: 'id' })
        items.createIndex('byInstitution', 'institutionId')
        db.createObjectStore('flows', { keyPath: 'id' })
        db.createObjectStore('closes', { keyPath: 'month' })
        db.createObjectStore('settings')
      }
    },
  })
}

let dbPromise: Promise<DB> | null = null

/** Uygulamanın tek veritabanı bağlantısı. */
export function getDB(): Promise<DB> {
  dbPromise ??= openFinTrackDB()
  return dbPromise
}

/**
 * Tarayıcıdan verinin otomatik silinmemesini ister (veri kaybını önlemenin 1. katmanı).
 * Tarayıcı reddedebilir; sonucu ekranda gösteririz.
 */
export async function requestPersistentStorage(): Promise<boolean | 'unsupported'> {
  if (!navigator.storage?.persist) return 'unsupported'
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}
