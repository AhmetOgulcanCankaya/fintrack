import { createContext, useContext, useEffect, useState } from 'react'

// Gezinme durumu ve bildirim bağlamı (Shell'den ayrı: bileşen dosyaları yalnızca bileşen dışa aktarsın, hızlı yenileme çalışsın).

export const VIEWS = ['summary', 'assets', 'flows', 'emergency', 'plan', 'close', 'report', 'data'] as const
export type View = (typeof VIEWS)[number]
export const ADD_TABS = ['item', 'inst', 'flow', 'cur'] as const
export type AddTab = (typeof ADD_TABS)[number]

export interface Toast { msg: string; undo?: () => void | Promise<void> }
/** Panellerin kısa bildirim (ve isteğe bağlı "Geri al") göstermesi için. */
export const NotifyContext = createContext<(msg: string, undo?: Toast['undo']) => void>(() => {})
export const useNotify = () => useContext(NotifyContext)

const fromHash = (): View => VIEWS.find((v) => v === location.hash.slice(1)) ?? 'summary'

/** Bölüm, adres çubuğundaki #bolum ile eşleşir: geri düğmesi ve yer imi çalışır. */
export function useView(): [View, (v: View) => void] {
  const [view, set] = useState<View>(fromHash)
  useEffect(() => {
    const on = () => { set(fromHash()); scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return [view, (v) => { location.hash = v }]
}
