import { migrateSnapshot } from '../db/migrate'
import type { Snapshot } from '../db/repo'
import { encryptText } from '../backup/crypto'
import { normalizeCountry } from '../domain/country'
import { ImportError } from './prototype'

const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n)
const bad = (detail: string): never => { throw new ImportError('invalidBackup', detail) }

/** İçerik doğrulaması: bozuk yedek, mevcut veriyi silmeden önce (replaceAll'dan önce) reddedilir. */
function validateContents(s: Snapshot) {
  const r = s.settings!.rates
  for (const k of ['TRY', 'RON', 'USD'] as const) if (!(r?.[k] > 0)) bad(`${k}`)
  for (const [code, c] of Object.entries(r.custom ?? {})) if (!(c?.rate > 0)) bad(code)
  for (const c of s.closes) {
    if (typeof c.month !== 'string') bad('close')
    for (const k of ['TRY', 'RON', 'USD'] as const) if (!(c.rates?.[k] > 0)) bad(`${c.month} ${k}`)
  }
  const inst = new Set<string>()
  for (const i of s.institutions) { if (!i.id) bad('institution'); inst.add(i.id) }
  const ids = new Set<string>()
  for (const it of s.items) {
    const name = String(it.name ?? it.id)
    if (!it.id || ids.has(it.id)) bad(name)
    ids.add(it.id)
    if (!inst.has(it.institutionId)) bad(name)
    if (!num(it.kind === 'metal' ? it.quantity : it.amount)) bad(name)
  }
  for (const f of s.flows) if (!f.id || !num(f.amount)) bad(String(f.name ?? f.id))
}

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
  validateContents(s)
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
