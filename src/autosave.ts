import { openDB } from 'idb'
import type { Snapshot } from './db/repo'

// Otomatik dosyaya kaydetme (File System Access API: Chrome ve Edge masaüstü). Kullanıcı bir kez dosya seçer,
// uygulama bu dosyayı zamanlayıcıyla ve önemli işlemlerden sonra günceller. Dosya tutamacı ayrı küçük bir
// veritabanında durur, ana veri şemasına ve yedeğe karışmaz.

type Handle = FileSystemFileHandle & {
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionState>
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>
}
type Picker = (o: object) => Promise<Handle>

export const autosaveSupported = () => typeof window !== 'undefined' && 'showSaveFilePicker' in window

const store = () => openDB('fintrack-autosave', 1, { upgrade: (db) => db.createObjectStore('h') })
export const loadHandle = async (): Promise<Handle | null> => (await (await store()).get('h', 'file')) ?? null
const saveHandle = async (h: Handle | null) => {
  const db = await store()
  await (h ? db.put('h', h, 'file') : db.delete('h', 'file'))
}

/** Kullanıcıya dosya seçtirir (tıklama içinde çağrılmalı). İptal edilirse null. */
export async function pickFile(): Promise<Handle | null> {
  try {
    const h = await (window as unknown as { showSaveFilePicker: Picker }).showSaveFilePicker({
      suggestedName: 'fintrack-otomatik.json', types: [{ description: 'FinTrack', accept: { 'application/json': ['.json'] } }],
    })
    await saveHandle(h)
    return h
  } catch (e) {
    if ((e as DOMException).name === 'AbortError') return null
    throw e
  }
}
export const forgetFile = () => saveHandle(null)

/** İzin var mı? `ask` doğruysa (tıklama içinde) tarayıcıdan izin ister. */
export async function hasPermission(h: Handle, ask = false): Promise<boolean> {
  if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return true
  return ask && (await h.requestPermission({ mode: 'readwrite' })) === 'granted'
}

export async function writeSnapshot(h: Handle, s: Snapshot) {
  const w = await h.createWritable()
  await w.write(JSON.stringify(s, null, 1))
  await w.close()
}

/** Verinin kısa parmak izi (exportedAt hariç). Değişiklik dosyaya dokunmadan, bellekte bununla anlaşılır. */
export function fingerprint(s: Snapshot): string {
  const json = JSON.stringify({ ...s, exportedAt: '' })
  let h = 5381
  for (let i = 0; i < json.length; i++) h = (Math.imul(h, 33) ^ json.charCodeAt(i)) | 0
  return `${json.length}:${(h >>> 0).toString(36)}`
}
