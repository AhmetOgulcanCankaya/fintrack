import type { DB } from './db'
import type { Institution, Item, MonthlyClose, MonthlyFlow, Settings } from './types'

// Veri erişim katmanı: arayüz IndexedDB'yi doğrudan değil, bu fonksiyonlar üzerinden kullanır.
// Her fonksiyon `db`'yi parametre alır; böylece testlerde sahte bir veritabanı verilebilir.

const SETTINGS_KEY = 'app'

/** Tüm verinin tek parça hali: içe/dışa aktarma ve yedek bu biçimi kullanır. */
export interface Snapshot {
  format: 'fintrack'
  version: 1
  exportedAt: string
  institutions: Institution[]
  items: Item[]
  flows: MonthlyFlow[]
  closes: MonthlyClose[]
  settings: Settings | null
}

const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order

// Kurumlar
export const listInstitutions = async (db: DB) => (await db.getAll('institutions')).sort(byOrder)
export const putInstitution = (db: DB, v: Institution) => db.put('institutions', v)

/** Kurumu ve ona bağlı tüm kalemleri tek işlemde (transaction) siler. */
export async function deleteInstitution(db: DB, id: string) {
  const tx = db.transaction(['institutions', 'items'], 'readwrite')
  const itemIds = await tx.objectStore('items').index('byInstitution').getAllKeys(id)
  await Promise.all([
    ...itemIds.map((k) => tx.objectStore('items').delete(k)),
    tx.objectStore('institutions').delete(id),
  ])
  await tx.done
}

// Kalemler
export const listItems = async (db: DB) => (await db.getAll('items')).sort(byOrder)
export const listItemsByInstitution = async (db: DB, institutionId: string) =>
  (await db.getAllFromIndex('items', 'byInstitution', institutionId)).sort(byOrder)
export const putItem = (db: DB, v: Item) => db.put('items', v)
export const deleteItem = (db: DB, id: string) => db.delete('items', id)

// Aylık akışlar
export const listFlows = async (db: DB) => (await db.getAll('flows')).sort(byOrder)
export const putFlow = (db: DB, v: MonthlyFlow) => db.put('flows', v)
export const deleteFlow = (db: DB, id: string) => db.delete('flows', id)

// Aylık kapanışlar: değişmez. Aynı ay ikinci kez kapatılamaz.
export const listCloses = async (db: DB) =>
  (await db.getAll('closes')).sort((a, b) => a.month.localeCompare(b.month))
export async function addClose(db: DB, v: MonthlyClose) {
  // `add`, anahtar zaten varsa hata verir (`put` ise üzerine yazardı).
  await db.add('closes', v)
}

// Ayarlar
export const getSettings = async (db: DB) => (await db.get('settings', SETTINGS_KEY)) ?? null
export const putSettings = (db: DB, v: Settings) => db.put('settings', v, SETTINGS_KEY)

export async function exportSnapshot(db: DB): Promise<Snapshot> {
  const [institutions, items, flows, closes, settings] = await Promise.all([
    listInstitutions(db),
    listItems(db),
    listFlows(db),
    listCloses(db),
    getSettings(db),
  ])
  return {
    format: 'fintrack',
    version: 1,
    exportedAt: new Date().toISOString(),
    institutions,
    items,
    flows,
    closes,
    settings,
  }
}

/**
 * Tüm veriyi verilen anlık görüntüyle değiştirir. Tek transaction: ya hepsi yazılır ya hiçbiri.
 * Yarıda kalan bir içe aktarma veritabanını yarım bırakmaz.
 */
export async function replaceAll(db: DB, s: Snapshot) {
  const stores = ['institutions', 'items', 'flows', 'closes', 'settings'] as const
  const tx = db.transaction(stores, 'readwrite')
  await Promise.all(stores.map((n) => tx.objectStore(n).clear()))
  await Promise.all([
    ...s.institutions.map((v) => tx.objectStore('institutions').put(v)),
    ...s.items.map((v) => tx.objectStore('items').put(v)),
    ...s.flows.map((v) => tx.objectStore('flows').put(v)),
    ...s.closes.map((v) => tx.objectStore('closes').put(v)),
    ...(s.settings ? [tx.objectStore('settings').put(s.settings, SETTINGS_KEY)] : []),
  ])
  await tx.done
}

export async function isEmpty(db: DB) {
  return (await db.count('institutions')) === 0 && (await db.count('items')) === 0
}
