import { convertPrototype, ImportError, parsePrototypeJson, type ImportResult } from './prototype'
import { parseSnapshot } from './snapshot'

export { ImportError }

/** Yapıştırılan metin veya dosya: FinTrack yedeği mi, prototip çıktısı mı, kendisi anlar. */
export function importAny(text: string): ImportResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new ImportError('invalidJson')
  }
  if ((raw as { format?: unknown } | null)?.format === 'fintrack') {
    return { snapshot: parseSnapshot(raw), warnings: [] }
  }
  return convertPrototype(parsePrototypeJson(text))
}
