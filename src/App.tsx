import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getDB, requestPersistentStorage } from './db/db'
import { replaceAll } from './db/repo'
import type { Item } from './db/types'
import { itemValueEur, totalEur } from './domain/value'
import { LANGUAGES } from './i18n'
import { convertPrototype, ImportError, parsePrototypeJson } from './import/prototype'
import { useFinTrackData } from './useFinTrackData'

// 1. hafta ekranı: veri katmanının ve içe aktarmanın çalıştığını gösteren basit bir sayfa.
// Asıl pano 2. haftada gelecek.

export default function App() {
  const { t, i18n } = useTranslation()
  const { db, data, error, reload } = useFinTrackData()
  const [persist, setPersist] = useState<boolean | 'unsupported' | null>(null)

  useEffect(() => {
    requestPersistentStorage().then(setPersist, () => setPersist(false))
  }, [])

  const lang = i18n.resolvedLanguage ?? 'en'
  const nf = (n: number, d = 0) =>
    new Intl.NumberFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }).format(n)

  const s = data?.settings
  const hasData = !!data && data.items.length > 0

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

      <section className="pan">
        <h2>{t('data.title')}</h2>
        {!hasData && <p className="muted">{t('data.empty')}</p>}
        {data && hasData && s && (
          <>
            <p className="muted">
              {[
                t('data.institutions', { count: data.institutions.length }),
                t('data.items', { count: data.items.length }),
                t('data.flows', { count: data.flows.length }),
                t('data.closes', { count: data.closes.length }),
              ].join(' · ')}
            </p>
            <p className="muted small">
              {t('data.rates', { TRY: nf(s.rates.TRY, 2), RON: nf(s.rates.RON, 4), USD: nf(s.rates.USD, 4), date: s.rates.date })}
            </p>
            <p className="big">
              {nf(totalEur(data.institutions, data.items, s.rates, s.goldPrices))} €
              <span className="muted small"> {t('data.total')}</span>
            </p>
            <table>
              <tbody>
                {data.institutions.map((inst) => (
                  <InstitutionRows key={inst.id} name={inst.name} included={inst.included}
                    items={data.items.filter((i) => i.institutionId === inst.id)}
                    value={(it) => itemValueEur(it, s.rates, s.goldPrices)} nf={nf} />
                ))}
              </tbody>
            </table>
            <button className="btn" onClick={async () => {
              if (!db || !confirm(t('data.clearConfirm'))) return
              await replaceAll(db, { format: 'fintrack', version: 1, exportedAt: '', institutions: [], items: [], flows: [], closes: [], settings: null })
              await reload()
            }}>{t('data.clear')}</button>
          </>
        )}
      </section>

      <ImportPanel onImported={reload} />
    </main>
  )
}

function InstitutionRows(p: {
  name: string; included: boolean; items: Item[]; value: (i: Item) => number; nf: (n: number, d?: number) => string
}) {
  const { t } = useTranslation()
  return (
    <>
      <tr className={'gh' + (p.included ? '' : ' off')}>
        <td colSpan={2}>{p.name}{!p.included && <span className="tag">{t('data.excluded')}</span>}</td>
        <td className="num">{p.nf(p.items.reduce((sum, i) => sum + p.value(i), 0))} €</td>
      </tr>
      {p.items.map((it) => (
        <tr key={it.id} className={p.included && it.included ? '' : 'off'}>
          <td>
            {it.name}
            {it.owner === 'spouse' && <span className="muted small"> ({t('data.spouse')})</span>}
            <small>
              {it.kind === 'gold'
                ? t(`goldUnit.${it.goldUnit}`, { count: it.quantity })
                : `${p.nf(it.amount)} ${it.currency}`}
            </small>
          </td>
          <td><span className="tag">{t(`role.${it.role}`)}</span></td>
          <td className="num">{p.nf(p.value(it))} €</td>
        </tr>
      ))}
    </>
  )
}

function ImportPanel({ onImported }: { onImported: () => Promise<void> }) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; lines: string[] } | null>(null)

  async function run(json: string) {
    try {
      const { snapshot, warnings } = convertPrototype(parsePrototypeJson(json))
      await replaceAll(await getDB(), snapshot)
      await onImported()
      setMsg({
        ok: true,
        lines: [
          t('import.done', { institutions: snapshot.institutions.length, items: snapshot.items.length, flows: snapshot.flows.length }),
          ...warnings.map((w) => t(`import.warnings.${w.key as 'missingField' | 'noIncome'}`, { field: w.field })),
        ],
      })
      setText('')
    } catch (e) {
      const key = e instanceof ImportError ? (e.message as 'invalidJson' | 'notPrototype' | 'missingRates') : null
      setMsg({ ok: false, lines: [key ? t(`import.errors.${key}`) : String(e)] })
    }
  }

  return (
    <section className="pan">
      <h2>{t('import.title')}</h2>
      <p className="muted">{t('import.help')}</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t('import.placeholder')} rows={6} />
      <div className="row">
        <button className="btn p" disabled={!text.trim()} onClick={() => void run(text)}>{t('import.submit')}</button>
        <label className="muted small">
          {t('import.file')}{' '}
          <input type="file" accept="application/json,.json" onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f) await run(await f.text())
            e.target.value = ''
          }} />
        </label>
      </div>
      <p className="muted small">{t('import.replaceWarning')}</p>
      {msg && <div className={msg.ok ? 'ok' : 'err'}>{msg.lines.map((l, i) => <p key={i}>{l}</p>)}</div>}
    </section>
  )
}
