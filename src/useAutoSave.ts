import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { autosaveSupported, fingerprint, forgetFile, hasPermission, loadHandle, pickFile, rememberFile, writeSnapshot, type FileHandle } from './autosave'
import type { Snapshot } from './db/repo'

/** Zamanlayıcı aralığı: her değişiklikte değil, dosya erişimi yükü olmasın diye 10 dakikada bir. */
export const AUTOSAVE_MS = 10 * 60 * 1000
const LAST_KEY = 'autosaveLast'
const PRINT_KEY = 'autosavePrint'
// Şifreli kayıt seçildi mi? Parolanın kendisi hiçbir yerde saklanmaz; yalnızca bu bayrak kalır.
const ENC_KEY = 'autosaveEnc'

type Status = 'off' | 'ready' | 'needsPermission' | 'needsPassword' | 'error'

/**
 * Otomatik kayıt: açıksa her AUTOSAVE_MS'de (veri değiştiyse) ve `saveNow` ile (kapanış, rapor, elle) dosyaya yazar.
 * Değişiklik dosyaya dokunmadan anlaşılır: son yazılan verinin parmak izi bu tarayıcıda saklanır.
 * İzin tarayıcı yeniden açılınca düşebilir; o zaman durum "needsPermission" olur ve kullanıcı tek tıkla verir.
 */
export function useAutoSave(data: Snapshot | null) {
  const supported = autosaveSupported()
  const [status, setStatus] = useState<Status>('off')
  const [lastAt, setLastAt] = useState<string | null>(() => localStorage.getItem(LAST_KEY))
  const [savedPrint, setSavedPrint] = useState<string | null>(() => localStorage.getItem(PRINT_KEY))
  const [saving, setSaving] = useState(false)
  const latest = useRef(data)
  useEffect(() => { latest.current = data }, [data])
  const busy = useRef(false)
  // Parola yalnızca bellekte (sekme kapanınca yok olur). Bayrak açıkken parola yoksa şifresiz yazmak yerine durulur.
  const pw = useRef('')
  const [encrypted, setEncrypted] = useState(() => localStorage.getItem(ENC_KEY) === '1')
  const print = useMemo(() => (data?.settings ? fingerprint(data) : null), [data])

  const write = useCallback(async (snap: Snapshot | null, force: boolean) => {
    if (!snap?.settings || busy.current) return // aynı anda tek yazma: dosya üst üste açılmaz
    const fp = fingerprint(snap)
    if (!force && fp === localStorage.getItem(PRINT_KEY)) return // değişiklik yoksa dosyaya hiç dokunma
    if (localStorage.getItem(ENC_KEY) === '1' && !pw.current) return setStatus('needsPassword')
    busy.current = true
    setSaving(true)
    try {
      const h = await loadHandle()
      if (!h) return
      if (!(await hasPermission(h, force))) return setStatus('needsPermission')
      await writeSnapshot(h, { ...snap, exportedAt: new Date().toISOString() }, pw.current || undefined)
      const at = new Date().toISOString()
      localStorage.setItem(LAST_KEY, at)
      localStorage.setItem(PRINT_KEY, fp)
      setLastAt(at)
      setSavedPrint(fp)
      setStatus('ready')
    } catch {
      setStatus('error')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }, [])

  // Açılışta: kayıtlı dosya varsa durumu belirle.
  useEffect(() => {
    if (!supported) return
    void loadHandle().then(async (h) => {
      if (!h) return setStatus('off')
      if (!(await hasPermission(h))) return setStatus('needsPermission')
      setStatus(localStorage.getItem(ENC_KEY) === '1' ? 'needsPassword' : 'ready')
    })
  }, [supported])

  useEffect(() => {
    // Hata durumunda da dene: çoğu hata geçicidir (kilitli klasör, dolu disk); izin/parola ise kullanıcıyı bekler.
    if (status !== 'ready' && status !== 'error') return
    const id = setInterval(() => void write(latest.current, false), AUTOSAVE_MS)
    return () => clearInterval(id)
  }, [status, write])

  return {
    supported, status, lastAt, saving, encrypted,
    /** Parolayı belleğe alır (boş = şifrelemeyi kapat) ve hemen yeniden yazar; şifreli/şifresiz geçiş dosyaya anında yansır. */
    setPassword: async (p: string) => {
      pw.current = p
      if (p) localStorage.setItem(ENC_KEY, '1'); else localStorage.removeItem(ENC_KEY)
      setEncrypted(!!p)
      if (status === 'needsPassword') setStatus('ready')
      if (status !== 'off') await write(latest.current, true)
    },
    /** Dosyaya henüz yazılmamış değişiklik var mı (dosya okunmadan, bellekte). */
    dirty: status !== 'off' && print !== null && print !== savedPrint,
    /** Hemen yaz (kapanış, rapor ya da "Şimdi kaydet"); tıklama içinde çağrılırsa gerekirse izin de ister. */
    saveNow: (snap: Snapshot | null = latest.current) => (status === 'off' ? Promise.resolve() : write(snap, true)),
    choose: async () => { if (await pickFile()) await write(latest.current, true) },
    grant: () => write(latest.current, true),
    /** Yüklenen yedek dosyasını otomatik kayıt dosyası yapar ve hemen yazar (tıklama içinde: izin ister). */
    adopt: async (h: FileHandle) => { await rememberFile(h); await write(latest.current, true) },
    disable: async () => { pw.current = ''; localStorage.removeItem(ENC_KEY); setEncrypted(false); await forgetFile(); localStorage.removeItem(PRINT_KEY); setSavedPrint(null); setStatus('off') },
  }
}
