import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGES } from '../i18n'

export const VIEWS = ['summary', 'assets', 'flows', 'plan', 'close', 'data'] as const
export type View = (typeof VIEWS)[number]
export const ADD_TABS = ['item', 'inst', 'flow', 'cur'] as const
export type AddTab = (typeof ADD_TABS)[number]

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
  children: ReactNode
}

/** Sol kenar çubuğu (mobilde menü), sabit üst başlık, sağ altta + düğmesi ve Ekle çekmecesi. */
export function Shell({ view, setView, total, backupDays, dark, setDark, add, setAdd, addForm, children }: Props) {
  const { t, i18n } = useTranslation()
  const [menu, setMenu] = useState(false)
  const sheet = useRef<HTMLElement>(null)
  const lang = i18n.resolvedLanguage ?? 'en'
  const open = menu || add !== null

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); setAdd(null) } }
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [setAdd])
  // Çekmece açılınca ya da sekme değişince ilk alana odak.
  useEffect(() => { if (add) sheet.current?.querySelector<HTMLElement>('input, select')?.focus() }, [add])

  const go = (v: View) => { setMenu(false); setView(v) }
  const pick = (tab: AddTab) => { setMenu(false); setAdd(tab) }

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
        <div className="seg m-only" role="group" aria-label={t('lang.label')}>
          {LANGUAGES.map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => void i18n.changeLanguage(l)}>{t(`lang.${l}`)}</button>
          ))}
        </div>
        <button className="nav quiet" aria-pressed={dark} onClick={() => setDark(!dark)}>{dark ? '☀' : '☾'} {t('theme.dark')}</button>
      </aside>

      <div className="main">
        <header className="hdr">
          <button className="ham" aria-label={t('nav.menu')} aria-expanded={menu} onClick={() => setMenu(true)}>☰</button>
          <span className="ttl">{t(`nav.${view}`)}</span>
          <div className="tot"><small>{t('data.total')}</small><b>{total}</b></div>
          {backupDays !== null && (
            <button className="chip warn d-only" onClick={() => go('data')}>{t('nav.backupAge', { days: backupDays })}</button>
          )}
          <div className="seg d-only" role="group" aria-label={t('lang.label')}>
            {LANGUAGES.map((l) => (
              <button key={l} aria-pressed={lang === l} onClick={() => void i18n.changeLanguage(l)}>{t(`lang.${l}`)}</button>
            ))}
          </div>
          <button className="btn p sm d-only" onClick={() => setAdd('flow')}>+ {t('nav.add')}</button>
        </header>
        <main className="wrap" id="content">{children}</main>
      </div>

      <button className="fab" aria-label={t('nav.add')} onClick={() => setAdd('item')}>+</button>
      {open && <div className="scrim" onClick={() => { setMenu(false); setAdd(null) }} />}
      {add && (
        <section className="sheet" role="dialog" aria-modal="true" aria-label={t('nav.add')} ref={sheet}>
          <header>
            <div className="tabs" role="tablist">
              {ADD_TABS.map((a) => (
                <button key={a} role="tab" aria-selected={add === a} onClick={() => setAdd(a)}>{t(`nav.addTab.${a}`)}</button>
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
