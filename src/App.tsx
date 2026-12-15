import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DataView } from './components/DataView'
import { Editors } from './components/Editors'
import { ImportPanel } from './components/ImportPanel'
import { requestPersistentStorage } from './db/db'
import { getSettings, putSettings, replaceAll } from './db/repo'
import { defaultSettings, emptySnapshot } from './domain/defaults'
import { fetchEcbRates } from './domain/rates'
import { LANGUAGES } from './i18n'
import { downloadSnapshot } from './import/snapshot'
import { useFinTrackData } from './useFinTrackData'

// 1. hafta ekranı: veri katmanını, boş başlamayı ve içe/dışa aktarmayı gösteren basit bir sayfa.
// Asıl pano 2. haftada, tam düzenleme ekranları 4. haftada gelecek.

export default function App() {
  const { t, i18n } = useTranslation()
  const { db, data, error, reload } = useFinTrackData()
  const [persist, setPersist] = useState<boolean | 'unsupported' | null>(null)
  const [ratesFailed, setRatesFailed] = useState(false)

  useEffect(() => {
    requestPersistentStorage().then(setPersist, () => setPersist(false))
  }, [])

  // Spec: kurlar sayfa her açıldığında ECB'den çekilir; çekilemezse son kayıtlı kur kalır.
  const started = !!data?.settings
  useEffect(() => {
    if (!db || !started) return
    const ctrl = new AbortController()
    fetchEcbRates(ctrl.signal)
      .then(async (rates) => {
        const s = await getSettings(db)
        if (s && (s.rates.date !== rates.date || s.rates.source !== 'ecb')) {
          await putSettings(db, { ...s, rates })
          await reload()
        }
      })
      .catch(() => !ctrl.signal.aborted && setRatesFailed(true))
    return () => ctrl.abort()
  }, [db, started, reload])

  async function startEmpty() {
    if (!db) return
    const rates = await fetchEcbRates().catch(() => undefined)
    await replaceAll(db, emptySnapshot(defaultSettings(rates)))
    await reload()
  }

  const lang = i18n.resolvedLanguage ?? 'en'

  return (
    <main className="wrap">
      <header className="top">
        <div>
          <h1>{t('app.title')}</h1>
          <p className="muted">{t('app.tagline')}</p>
        </div>
        <div className="seg" role="group" aria-label={t('lang.label')}>
          {LANGUAGES.map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => void i18n.changeLanguage(l)}>
              {t(`lang.${l}`)}
            </button>
          ))}
        </div>
      </header>

      {error && <p className="err">{error}</p>}

      <section className="pan">
        <h2>{t('storage.title')}</h2>
        <p>{t('storage.local')}</p>
        {persist !== null && (
          <p className={persist === true ? 'ok' : 'warn'}>
            {persist === true ? t('storage.persisted') : persist === 'unsupported' ? t('storage.unsupported') : t('storage.notPersisted')}
          </p>
        )}
      </section>

      {db && data && !started && (
        <section className="pan">
          <h2>{t('start.title')}</h2>
          <p className="muted">{t('start.help')}</p>
          <button className="btn p" onClick={() => void startEmpty()}>{t('start.empty')}</button>
        </section>
      )}

      {db && data?.settings && (
        <>
          <DataView db={db} data={data} settings={data.settings} onChange={reload} ratesFailed={ratesFailed} />
          <Editors db={db} data={data} settings={data.settings} onChange={reload} />
          <section className="pan half">
            <h2>{t('backup.title')}</h2>
            <p className="muted">{t('backup.help')}</p>
            <div className="row">
              <button className="btn p" onClick={() => downloadSnapshot({ ...data, exportedAt: new Date().toISOString() })}>
                {t('backup.export')}
              </button>
              <button className="btn" onClick={async () => {
                if (!confirm(t('data.clearConfirm'))) return
                await replaceAll(db, emptySnapshot())
                await reload()
              }}>{t('data.clear')}</button>
            </div>
          </section>
        </>
      )}

      {db && data && (
        <ImportPanel hasData={started} onImport={async (s) => { await replaceAll(db, s); await reload() }} />
      )}
    </main>
  )
}
