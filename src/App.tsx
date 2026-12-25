import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ClosePanel } from './components/ClosePanel'
import { Dashboard } from './components/Dashboard'
import { DataView } from './components/DataView'
import { AddInstitution, AddItem, CurrencyForm, MetalPricesForm, RatesForm } from './components/Editors'
import { AddFlow, EmergencyPanel, FlowsPanel } from './components/Monthly'
import { Footer } from './components/Footer'
import { NotifyContext, useView, type AddTab, type Toast } from './components/nav'
import { Shell } from './components/Shell'
import { ImportPanel } from './components/ImportPanel'
import { PlanPanel } from './components/PlanPanel'
import { Report } from './components/Report'
import { requestPersistentStorage } from './db/db'
import { getSettings, putClose, putSettings, replaceAll } from './db/repo'
import { buildClose, missedMonth } from './domain/close'
import { sampleModified, sampleSnapshot } from './domain/sample'
import { daysSinceBackup, groupEur, includedItems } from './domain/value'
import { useMoney, useMonthLabel } from './components/format'
import { defaultSettings, emptySnapshot } from './domain/defaults'
import { fetchPublished, newerMetalPrices } from './domain/prices'
import { fetchEcbAll, fetchEcbRates, toRates } from './domain/rates'
import { LANGUAGES } from './i18n'
import { downloadCsv } from './domain/csv'
import { downloadSnapshot } from './import/snapshot'
import type { FileHandle } from './autosave'
import { useAutoSave } from './useAutoSave'
import { useChangesSinceBackup } from './useChangesSinceBackup'
import { AutoSave } from './components/AutoSave'
import { PasswordField } from './components/PasswordField'
import { exportSnapshot } from './db/repo'
import { useFinTrackData } from './useFinTrackData'

// Akış: yeni kullanıcı yalnızca "Başla" kartını görür. Boş başlayınca ilk adım (kurum + kalem ekleme)
// gelir; ilk kalem eklenince pano ve diğer her şey açılır. Böylece ilk ekran sade kalır.

export default function App() {
  const { t, i18n } = useTranslation()
  const { db, data, error, reload } = useFinTrackData()
  const [persist, setPersist] = useState<boolean | 'unsupported' | null>(null)
  const [ratesFailed, setRatesFailed] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [offerMonth, setOfferMonth] = useState<string | null>(null)
  // Yedekten yüklenen dosya (Chrome/Edge): otomatik kaydın bu dosyaya yazması önerilir.
  const [fileOffer, setFileOffer] = useState<FileHandle | null>(null)
  const [backupPw, setBackupPw] = useState('')
  const [sampleCleared, setSampleCleared] = useState(false)
  const monthLabel = useMonthLabel()
  const auto = useAutoSave(data)
  const changes = useChangesSinceBackup(data)
  // Render saf kalsın: "son 24 saatte otomatik kayıt" sayfanın açıldığı ana göre bakılır.
  const [openedAt] = useState(Date.now)
  const money = useMoney(data?.settings ?? defaultSettings())
  const [view, setView] = useView()
  const [add, setAdd] = useState<AddTab | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const notify = (msg: string, undo?: Toast['undo']) => setToast({ msg, undo })
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), toast.undo ? 5000 : 3000)
    return () => clearTimeout(id)
  }, [toast])
  // Gece modu isteğe bağlı: varsayılan açık tema. Seçim bu tarayıcıda hatırlanır (finans verisi değil).
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark')
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    requestPersistentStorage().then(setPersist, () => setPersist(false))
  }, [])

  // Spec: kurlar ve maden fiyatları sayfa her açıldığında güncellenir; çekilemezse son kayıtlı değer kalır.
  // Kurlar ECB'den (Frankfurter), maden fiyatları sitenin kendi prices.json dosyasından gelir.
  // İkisi tek ayar kaydında: birbirinin yazdığını ezmesin diye ikisi de gelince tek seferde yazılır.
  const started = !!data?.settings
  const hasItems = !!data?.items.length
  useEffect(() => {
    if (!db || !started) return
    const ctrl = new AbortController()
    void Promise.allSettled([fetchEcbAll(ctrl.signal), fetchPublished(ctrl.signal)]).then(async ([ecb, metals]) => {
      if (ctrl.signal.aborted) return
      if (ecb.status === 'rejected') setRatesFailed(true)
      const s = await getSettings(db)
      if (!s) return
      let next = s
      // Elle düzeltilen kur, ECB daha yeni bir kur yayımlayana kadar korunur.
      // Eklenen birimlerden ECB'de olanlar güncellenir, elle girilenler korunur.
      if (ecb.status === 'fulfilled' && !(s.rates.source === 'manual' && s.rates.date >= ecb.value.date)) {
        const rates = toRates(ecb.value, s.rates.custom)
        if (JSON.stringify(rates) !== JSON.stringify(s.rates)) next = { ...next, rates }
      }
      // Elle girilen maden fiyatı da daha yeni bir fiyat yayımlanana kadar korunur.
      const metalPrices = metals.status === 'fulfilled' ? newerMetalPrices(s.metalPrices, metals.value) : null
      if (metalPrices) next = { ...next, metalPrices }
      if (next !== s) {
        await putSettings(db, next)
        await reload()
      }
    })
    return () => ctrl.abort()
  }, [db, started, reload])

  async function start(sample: boolean) {
    if (!db) return
    const rates = await fetchEcbRates().catch(() => undefined)
    await replaceAll(db, sample ? sampleSnapshot(lang, rates) : emptySnapshot(defaultSettings(rates)))
    await reload()
  }

  // Örnek veri bandı: değiştirilmemiş örnek sormadan silinir, değiştirilmişse bir kez onay istenir.
  async function clearSample() {
    if (!db || !data) return
    if (sampleModified(data) && !confirm(t('sample.confirm'))) return
    await replaceAll(db, emptySnapshot())
    setSampleCleared(true)
    await reload()
  }

  async function backupNow(filename?: string, password?: string) {
    if (!db || !data?.settings) return
    const settings = { ...data.settings, lastBackupAt: new Date().toISOString() }
    await putSettings(db, settings)
    await downloadSnapshot({ ...data, settings, exportedAt: settings.lastBackupAt }, filename, password || undefined)
    await reload()
  }

  async function closeMonth(month: string) {
    if (!db || !data?.settings) return
    await putClose(db, buildClose(data, data.settings, month))
    setOfferMonth(month)
    await reload()
    void auto.saveNow(await exportSnapshot(db)) // önemli işlem: kapanıştan hemen sonra otomatik kayıt
  }

  const lang = i18n.resolvedLanguage ?? 'en'

  const p = db && data?.settings && hasItems ? { db, data, settings: data.settings, onChange: reload } : null
  const total = p ? groupEur(includedItems(p.data.institutions, p.data.items), (i) => i.kind, p.settings.rates, p.settings.metalPrices).reduce((n, g) => n + g.eur, 0) : 0
  const closeAdd = async () => { await reload(); notify(t('nav.added', { what: t(`nav.addTab.${add ?? 'item'}`) })); setAdd(null) }
  const addForm = p && (() => {
    const q = { ...p, onChange: closeAdd }
    return add === 'item' ? <AddItem {...q} /> : add === 'inst' ? <AddInstitution {...q} /> : add === 'flow' ? <AddFlow {...q} /> : <CurrencyForm {...q} />
  })()

  if (p) {
    const { db, data } = p
    const missed = missedMonth(data.closes, p.settings)
    const days = daysSinceBackup(p.settings)
    return (
      <>
        <Shell view={view} setView={setView} total={money(total)} backupDays={days >= 30 && !p.settings.sample ? Math.floor(days) : null}
          dark={dark} setDark={setDark} add={add} setAdd={setAdd} addForm={addForm} toast={toast} dismissToast={() => setToast(null)}
          onClearSample={p.settings.sample ? () => void clearSample() : undefined}>
          <NotifyContext.Provider value={notify}>
          {error && <p className="err" role="alert">{error}</p>}
          {p.settings.sample && (
            <section className="pan banner" aria-labelledby="sample-title">
              <div>
                <strong id="sample-title">{t('sample.title')}</strong>
                <p className="muted small" style={{ margin: 0 }}>{t('sample.help')}</p>
              </div>
              <button className="btn p" onClick={() => void clearSample()}>{t('sample.action')}</button>
            </section>
          )}
          {auto.status === 'error' && (
            <section className="pan banner" role="alert">
              <span className="warn">{t('autosave.error')}</span>
              <button className="btn" onClick={() => void auto.saveNow()}>{t('autosave.saveNow')}</button>
            </section>
          )}
          {fileOffer && (
            <section className="pan banner" role="status">
              <span>{t('import.adoptHelp', { name: fileOffer.name })}</span>
              <div className="row">
                <button className="btn p" onClick={async () => {
                  await auto.adopt(fileOffer)
                  notify(t('import.adopted', { name: fileOffer.name }))
                  setFileOffer(null)
                }}>{t('import.adopt')}</button>
                <button className="btn" onClick={() => setFileOffer(null)}>{t('close.later')}</button>
              </div>
            </section>
          )}
          {view === 'summary' && (
            <>
              {(days >= 30 || changes >= 10) && !p.settings.sample && !(auto.lastAt && auto.status === 'ready' && openedAt - Date.parse(auto.lastAt) < 86_400_000) && (
                <section className="pan banner" role="status">
                  <span>{days < 30 ? t('backupReminder.changes', { n: changes })
                    : p.settings.lastBackupAt ? t('backupReminder.old', { days: Math.floor(days) }) : t('backupReminder.never')}</span>
                  <button className="btn p" onClick={() => void backupNow()}>{t('backupReminder.action')}</button>
                </section>
              )}
              {missed && !offerMonth && (
                <section className="pan banner" role="status">
                  <span>{t('close.missed', { month: monthLabel(missed) })}</span>
                  <button className="btn p" onClick={() => void closeMonth(missed)}>{t('close.action')}</button>
                </section>
              )}
              <Dashboard {...p} ratesFailed={ratesFailed} />
            </>
          )}
          {view === 'assets' && <DataView {...p} />}
          {view === 'flows' && <FlowsPanel {...p} onAdd={() => setAdd('flow')} />}
          {view === 'emergency' && <EmergencyPanel {...p} />}
          {view === 'plan' && <PlanPanel db={db} settings={p.settings} onChange={reload} />}
          {view === 'close' && (
            <ClosePanel data={data} settings={p.settings} onClose={closeMonth} offerMonth={offerMonth}
              onBackup={async (f, p) => { await backupNow(f, p); setOfferMonth(null) }} onDismissOffer={() => setOfferMonth(null)} />
          )}
          {view === 'report' && (
            <section className="pan">
                <div className="dash-top">
                  <h2>{t('report.preview')}</h2>
                  <button className="btn p" onClick={() => { void auto.saveNow(); window.print() }}>{t('report.button')}</button>
                </div>
                <p className="muted small">{t('report.previewHelp')}</p>
                <div className="rp-frame"><Report data={data} settings={p.settings} preview /></div>
              </section>
          )}
          {view === 'data' && (
            <>
              <section className="pan">
                <h2>{t('backup.title')}</h2>
                <p className="muted">{t('backup.help')}</p>
                <PasswordField label={t('backup.password')} value={backupPw} onChange={setBackupPw} describedBy="pw-help" />
                <p id="pw-help" className="muted small">{t('backup.passwordHelp')}</p>
                <div className="row">
                  <button className="btn p" onClick={() => void backupNow(undefined, backupPw)}>{backupPw ? t('backup.exportEncrypted') : t('backup.export')}</button>
                  <button className="btn" onClick={() => { void auto.saveNow(); window.print() }}>{t('report.button')}</button>
                  <button className="btn" onClick={() => downloadCsv(data)}>{t('backup.csv')}</button>
                </div>
                <AutoSave auto={auto} />
              </section>
              <RatesForm {...p} />
              <MetalPricesForm {...p} />
              <ImportPanel hasData onImport={async (sn) => { await replaceAll(db, sn); await reload() }} onBackupFile={setFileOffer} />
              <section className="pan">
                <h2>{t('storage.title')}</h2>
                <p>{t('storage.local')}</p>
                {persist !== null && (
                  <p className={persist === true ? 'ok' : 'warn'}>
                    {persist === true ? t('storage.persisted') : persist === 'unsupported' ? t('storage.unsupported') : t('storage.notPersisted')}
                  </p>
                )}
              </section>
              <section className="pan danger">
                <h2>{t('data.clear')}</h2>
                <div className="row">
                  <button className="btn" onClick={async () => {
                    if (!confirm(t('data.clearConfirm'))) return
                    await replaceAll(db, emptySnapshot())
                    await reload()
                  }}>{t('data.clear')}</button>
                </div>
              </section>
            </>
          )}
          </NotifyContext.Provider>
        </Shell>
        <Report data={data} settings={p.settings} />
      </>
    )
  }

  return (
    <>
    <div className="wrap">
      <header className="top">
        <div>
          <h1>{t('app.title')}</h1>
          <p className="muted">{t('app.tagline')}</p>
        </div>
        <div className="row">
          <div className="seg" role="group" aria-label={t('lang.label')}>
            {LANGUAGES.map((l) => (
              <button key={l} lang={l} aria-pressed={lang === l} onClick={() => void i18n.changeLanguage(l)}>
                {t(`lang.${l}`)}
              </button>
            ))}
          </div>
          <button className="btn icon" aria-pressed={dark} title={t('theme.dark')} aria-label={t('theme.dark')}
            onClick={() => setDark(!dark)}>{dark ? '☀' : '☾'}</button>
        </div>
      </header>
      {/* header, main'in kardeşi olsun diye (banner landmark); main ızgarayı bozmasın diye display: contents */}
      <main className="contents">

      {error && <p className="err" role="alert">{error}</p>}

      {db && data && !started && sampleCleared && <p className="pan ok" role="status">{t('sample.cleared')}</p>}
      {db && data && !started && (
        <section className="pan">
          <h2>{t('start.title')}</h2>
          <p className="muted">{t('start.help')}</p>
          <div className="row">
            <button className="btn p" onClick={() => void start(false)}>{t('start.empty')}</button>
            <button className="btn" onClick={() => void start(true)}>{t('start.sample')}</button>
            <button className="btn" aria-expanded={showImport} onClick={() => setShowImport(!showImport)}>{t('start.import')}</button>
          </div>
          <p className="muted small">{t('storage.local')}</p>
        </section>
      )}

      {db && data?.settings && !hasItems && (() => {
        const p = { db, data, settings: data.settings, onChange: reload }
        return (
          <>
            <section className="pan">
              <h2>{t('first.title')}</h2>
              <ol className="steps">
                <li className={data.institutions.length ? 'done' : ''}>
                  {t('first.institution')}{data.institutions.length > 0 && <span className="sr-only"> ({t('first.done')})</span>}
                </li>
                <li>{t('first.item')}</li>
              </ol>
            </section>
            {data.institutions.length ? <AddItem {...p} /> : <AddInstitution {...p} />}
            <details className="pan half more">
              <summary>{t('first.more')}</summary>
              {data.institutions.length > 0 && <AddInstitution {...p} />}
              <CurrencyForm {...p} />
            </details>
          </>
        )
      })()}

      {db && data && (started ? hasItems : showImport) && (
        <ImportPanel hasData={started} onImport={async (s) => { await replaceAll(db, s); await reload() }} onBackupFile={setFileOffer} />
      )}

      </main>
    </div>
    <Footer />
    </>
  )
}
