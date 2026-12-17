import { useEffect, useRef, useState } from 'react'
import { fingerprint } from './autosave'
import type { Snapshot } from './db/repo'

const KEY = 'changesSinceBackup'

/**
 * Son yedekten bu yana kaç kez veri değişti (bu tarayıcıda sayılır, localStorage'da tutulur).
 * Yedek indirilince (lastBackupAt değişince) sıfırlanır.
 * shortcut: kurlar sayılmaz (açılışta ECB'den kendiliğinden güncellenir); elle kur düzeltmesi de sayılmaz. Gerekirse kur kaynağına göre ayır.
 */
export function useChangesSinceBackup(data: Snapshot | null): number {
  const [n, setN] = useState(() => Number(localStorage.getItem(KEY)) || 0)
  const prev = useRef<{ print: string; backup?: string } | null>(null)
  useEffect(() => {
    if (!data?.settings) return
    const { lastBackupAt, rates: _rates, ...rest } = data.settings
    const print = fingerprint({ ...data, settings: { ...rest, rates: null } } as unknown as Snapshot)
    const p = prev.current
    prev.current = { print, backup: lastBackupAt }
    if (!p || (p.print === print && p.backup === lastBackupAt)) return
    const reset = p.backup !== lastBackupAt
    setN((c) => {
      const v = reset ? 0 : c + 1
      localStorage.setItem(KEY, String(v))
      return v
    })
  }, [data])
  return n
}
