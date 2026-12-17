import { useCallback, useEffect, useRef, useState } from 'react'
import { autosaveSupported, forgetFile, hasPermission, loadHandle, pickFile, writeSnapshot } from './autosave'
import type { Snapshot } from './db/repo'

/** Zamanlayıcı aralığı: her değişiklikte değil, dosya erişimi yükü olmasın diye 10 dakikada bir. */
export const AUTOSAVE_MS = 10 * 60 * 1000
const LAST_KEY = 'autosaveLast'

type Status = 'off' | 'ready' | 'needsPermission' | 'error'

/**
 * Otomatik kayıt: açıksa her AUTOSAVE_MS'de (veri değiştiyse) ve `saveNow` ile (kapanış, rapor) dosyaya yazar.
 * İzin tarayıcı yeniden açılınca düşebilir; o zaman durum "needsPermission" olur ve kullanıcı tek tıkla verir.
 */
export function useAutoSave(data: Snapshot | null) {
  const supported = autosaveSupported()
  const [status, setStatus] = useState<Status>('off')
  const [lastAt, setLastAt] = useState<string | null>(() => localStorage.getItem(LAST_KEY))
  const latest = useRef(data)
  latest.current = data
  const lastJson = useRef('')

  const write = useCallback(async (snap: Snapshot | null, ask: boolean) => {
    const h = await loadHandle()
    if (!h || !snap?.settings) return
    try {
      if (!(await hasPermission(h, ask))) return setStatus('needsPermission')
      const json = JSON.stringify({ ...snap, exportedAt: '' })
      if (json === lastJson.current && !ask) return setStatus('ready')
      await writeSnapshot(h, { ...snap, exportedAt: new Date().toISOString() })
      lastJson.current = json
      const at = new Date().toISOString()
      localStorage.setItem(LAST_KEY, at)
      setLastAt(at)
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [])

  // Açılışta: kayıtlı dosya varsa durumu belirle.
  useEffect(() => {
    if (!supported) return
    void loadHandle().then(async (h) => setStatus(h ? ((await hasPermission(h)) ? 'ready' : 'needsPermission') : 'off'))
  }, [supported])

  useEffect(() => {
    if (status !== 'ready') return
    const id = setInterval(() => void write(latest.current, false), AUTOSAVE_MS)
    return () => clearInterval(id)
  }, [status, write])

  return {
    supported, status, lastAt,
    /** Önemli işlemden sonra hemen yaz (tıklama içinde çağrılırsa gerekirse izin de ister). */
    saveNow: (snap: Snapshot | null = latest.current) => (status === 'off' ? Promise.resolve() : write(snap, true)),
    choose: async () => { if (await pickFile()) await write(latest.current, true) },
    grant: () => write(latest.current, true),
    disable: async () => { await forgetFile(); setStatus('off') },
  }
}
