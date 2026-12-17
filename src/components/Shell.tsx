import { createContext, useContext, useEffect, useRef, useState, type KeyboardEvent as RKeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGES } from '../i18n'
import { Footer } from './Footer'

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

interface Props {
  view: View; setView: (v: View) => void
  total: string; backupDays: number | null
  dark: boolean; setDark: (d: boolean) => void
  add: AddTab | null; setAdd: (t: AddTab | null) => void
  /** Çekmecenin içeriği: seçili sekmenin formu. */
  addForm: ReactNode
  toast: Toast | null; dismissToast: () => void
  children: ReactNode
}

/** Sol kenar çubuğu (mobilde menü), sabit üst başlık, sağ altta + düğmesi ve Ekle çekmecesi. */
export function Shell({ view, setView, total, backupDays, dark, setDark, add, setAdd, addForm, toast, dismissToast, children }: Props) {
  const { t, i18n } = useTranslation()
  const [menu, setMenu] = useState(false)
  const sheet = useRef<HTMLElement>(null)
  const lang = i18n.resolvedLanguage ?? 'en'
  const open = menu || add !== null
  // Header ve + düğmesi son kullanılan sekmeyi açar; sekme seçimi hatırlanır.
  const [last, setLast] = useState<AddTab>('item')
  const openAdd = (tab: AddTab) => { setLast(tab); setAdd(tab) }
  // Çekmece kapanınca odak, onu açan düğmeye döner.
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (add) { if (!opener.current) opener.current = document.activeElement as HTMLElement }
    else { opener.current?.focus?.(); opener.current = null }
  }, [add])
  // shortcut: odak tuzağı yalnızca Tab/Shift+Tab döngüsü; ekran okuyucu sanal imleci için aria-modal'a güveniyor.
  const trap = (e: RKeyboardEvent) => {
    if (e.key !== 'Tab' || !sheet.current) return
    const f = [...sheet.current.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href]')].filter((x) => !x.hasAttribute('disabled'))
    if (!f.length) return
    const [a, z] = [f[0], f[f.length - 1]]
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
  }

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); setAdd(null) } }
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [setAdd])
  // Çekmece açılınca ya da sekme değişince ilk alana odak.
  useEffect(() => { if (add) sheet.current?.querySelector<HTMLElement>('input, select')?.focus() }, [add])

  const go = (v: View) => { setMenu(false); setView(v) }
  const pick = (tab: AddTab) => { setMenu(false); openAdd(tab) }

  return (
    <div className="app">
      <aside className={'side' + (menu ? ' on' : '')} aria-label={t('nav.label')}>
        <div className="brand">{t('app.title')}</div>
        <nav>
          {VIEWS.map((v) => (
            <button key={v} className="nav" aria-current={view === v ? 'page' : undefined} onClick={() => go(v)}>{t(`nav.${v}`)}</button>
          ))}
        </nav>
        <div className="grp">{t('nav.add')}</div>
        {ADD_TABS.map((a) => <button key={a} className="nav add" onClick={() => pick(a)}>+ {t(`nav.addTab.${a}`)}</button>)}
        <div className="spacer" />
        <div className="seg lang" role="group" aria-label={t('lang.label')}>
          {LANGUAGES.map((l) => (
            <button key={l} lang={l} aria-pressed={lang === l} onClick={() => void i18n.changeLanguage(l)}>{t(`lang.${l}`)}</button>
          ))}
        </div>
        <button className="nav quiet" aria-pressed={dark} onClick={() => setDark(!dark)}>{dark ? '☀' : '☾'} {t('theme.dark')}</button>
      </aside>

      <div className="main">
        <header className="hdr">
          <button className="ham" aria-label={t('nav.menu')} aria-expanded={menu} onClick={() => setMenu(true)}>☰</button>
          <h1 className="ttl">{t(`nav.${view}`)}</h1>
          <div className="tot" hidden={view === 'summary'}><small>{t('data.total')}</small><b>{total}</b></div>
          {backupDays !== null && (
            <button className="chip warn d-only" onClick={() => go('data')}>{Number.isFinite(backupDays) ? t('nav.backupAge', { days: backupDays }) : t('nav.backupNever')}</button>
          )}
          <button className="btn p sm d-only" onClick={() => openAdd(last)}>+ {t('nav.add')}</button>
        </header>
        <main className="wrap" id="content">{children}</main>
        <Footer />
      </div>

      <button className="fab" aria-label={t('nav.add')} onClick={() => openAdd(last)}>+</button>
      {open && <div className="scrim" onClick={() => { setMenu(false); setAdd(null) }} />}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.msg}</span>
          {toast.undo && <button onClick={() => { void toast.undo?.(); dismissToast() }}>{t('nav.undo')} <Countdown key={toast.msg} /></button>}
          <button aria-label={t('nav.dismiss')} onClick={dismissToast}>×</button>
        </div>
      )}
      {add && (
        <section className="sheet" role="dialog" aria-modal="true" aria-label={t('nav.add')} ref={sheet} onKeyDown={trap}>
          <header>
            <div className="tabs" role="tablist">
              {ADD_TABS.map((a) => (
                <button key={a} role="tab" aria-selected={add === a} onClick={() => openAdd(a)}>{t(`nav.addTab.${a}`)}</button>
              ))}
            </div>
            <button className="x" aria-label={t('nav.dismiss')} onClick={() => setAdd(null)}>×</button>
          </header>
          <div className="body" key={add}>{addForm}</div>
        </section>
      )}
    </div>
  )
}

/** Geri al düğmesindeki 5 saniyelik geri sayım (App'teki toast süresiyle aynı). */
function Countdown() {
  const [n, setN] = useState(5)
  useEffect(() => {
    const id = setInterval(() => setN((v) => Math.max(v - 1, 0)), 1000)
    return () => clearInterval(id)
  }, [])
  return <span aria-hidden="true">({n})</span>
}
