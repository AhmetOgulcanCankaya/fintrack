import { migrateSnapshot } from '../db/migrate'
import type { Snapshot } from '../db/repo'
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
  return migrateSnapshot(o as Snapshot)
}

/** Tüm veriyi .json dosyası olarak indirir. */
export function downloadSnapshot(s: Snapshot, filename = `fintrack-backup-${s.exportedAt.slice(0, 10)}.json`) {
  const blob = new Blob([JSON.stringify(s, null, 1)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}
