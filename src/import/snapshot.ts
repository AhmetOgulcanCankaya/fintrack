import { migrateSnapshot } from '../db/migrate'
import type { Snapshot } from '../db/repo'
import { encryptText } from '../backup/crypto'
import { normalizeCountry } from '../domain/country'
import { ImportError } from './prototype'

/** FinTrack'in kendi yedek dosyasını (.json) çözer ve basitçe doğrular. */
export function parseSnapshot(raw: unknown): Snapshot {
  const o = raw as Partial<Snapshot> | null
  if (!o || o.format !== 'fintrack' || o.version !== 1) throw new ImportError('notPrototype')
  for (const k of ['institutions', 'items', 'flows', 'closes'] as const) {
    if (!Array.isArray(o[k])) throw new ImportError('notPrototype')
  }
  // Ayarsız yedek "başlanmamış" görünür; "Başla"ya basınca aktarılan veri silinirdi.
  if (!o.settings) throw new ImportError('notPrototype')
  // Elle düzenlenmiş yedekte bozuk ülke kodu kaydı reddettirmez, boş bırakılır.
  const s = migrateSnapshot(o as Snapshot)
  return { ...s, institutions: s.institutions.map((i) => ({ ...i, country: normalizeCountry(i.country) })) }
}

/** Dosyaya yazılacak metin: düz JSON ya da (parola verilirse) şifreli zarf. İndirme ve otomatik kayıt ortak kullanır. */
export async function snapshotFileText(s: Snapshot, password?: string) {
  const json = JSON.stringify(s, null, 1)
  return password ? JSON.stringify(await encryptText(json, password)) : json
}

/** Tüm veriyi .json dosyası olarak indirir; parola verilirse dosya şifrelenir. */
export async function downloadSnapshot(s: Snapshot, filename = `fintrack-backup-${s.exportedAt.slice(0, 10)}.json`, password?: string) {
  const blob = new Blob([await snapshotFileText(s, password)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}
