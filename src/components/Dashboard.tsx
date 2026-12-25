import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DB } from '../db/db'
import { putSettings, type Snapshot } from '../db/repo'
import type { Item, Settings } from '../db/types'
import { allCurrencies, groupEur, includedItems } from '../domain/value'
import { flagInvalid, parseAmount, toInput, useLocale, useMoney, useNumberFormat, useRateFormat } from './format'

interface Props { db: DB; data: Snapshot; settings: Settings; onChange: () => Promise<void>; ratesFailed: boolean }

/** Pano: toplam varlık, para birimi ve rol dağılımı. Yalnızca "dahil" kalemler sayılır. */
export function Dashboard({ db, data, settings: s, onChange, ratesFailed }: Props) {
  const { t } = useTranslation()
  const nf = useNumberFormat()
  const money = useMoney(s)
  const rf = useRateFormat()
  const [who, setWho] = useState<'all' | 'me' | 'spouse'>('all')
  const items = includedItems(data.institutions, data.items).filter((i) => who === 'all' || i.owner === who)
  const byCurrency = groupEur(items, (i) => (i.kind === 'metal' ? i.metal : i.currency), s.rates, s.metalPrices)
  const byRole = groupEur(items, (i: Item) => i.role, s.rates, s.metalPrices)
  const total = byCurrency.reduce((sum, g) => sum + g.eur, 0)
  const unpriced = [...new Set(items.flatMap((i) => (i.kind === 'metal' && !(s.metalPrices[i.metal] > 0) ? [i.metal] : [])))]
  const custom = Object.entries(s.rates.custom ?? {})

  return (
    <section className="pan dash">
      <div className="dash-top">
        <h2>{t('dash.title')}</h2>
        <div className="seg" role="group" aria-label={t('dash.display')}>
          {allCurrencies(s.rates).map((c) => (
            <button key={c} aria-pressed={s.displayCurrency === c}
              onClick={async () => { await putSettings(db, { ...s, displayCurrency: c }); await onChange() }}>{c}</button>
          ))}
        </div>
      </div>
      {data.items.some((i) => i.owner === 'spouse') && (
        <div className="seg" role="group" aria-label={t('dash.owner')}>
          {(['all', 'me', 'spouse'] as const).map((w) => (
            <button key={w} aria-pressed={who === w} onClick={() => setWho(w)}>{t(`dash.who.${w}`)}</button>
          ))}
        </div>
      )}
      <p className="big">{money(total)}<span className="small muted">{t('data.total')}</span></p>
      <p className="muted small">
        {t('data.rates', { TRY: nf(s.rates.TRY, 2), RON: nf(s.rates.RON, 4), USD: nf(s.rates.USD, 4), date: s.rates.date })}
        {custom.map(([c, v]) => ` · ${rf(v.rate)} ${c}${v.ecb ? '' : ` (${t('rates.source.manual')})`}`).join('')}
        {' · '}{t(`rates.source.${s.rates.source}`)}
        {ratesFailed && <span className="warn"> · {t('rates.offline')}</span>}
      </p>
      {unpriced.length > 0 && <p className="warn small" role="alert">{t('dash.noMetalPrice', { metals: unpriced.map((m) => t(`metal.${m}`)).join(', ') })}</p>}
      <TotalCheck settings={s} totalEur={total} db={db} onChange={onChange} />
      <div className="dist">
        <Distribution title={t('dash.byCurrency')} total={total} money={money}
          rows={byCurrency.map((g) => ({ ...g, label: g.key === 'gold' || g.key === 'silver' ? t(`metal.${g.key}`) : g.key, cls: g.key === 'gold' || g.key === 'silver' ? 'r-gold' : '' }))} />
        <Distribution title={t('dash.byRole')} total={total} money={money}
          rows={byRole.map((g) => ({ ...g, label: t(`role.${g.key as Item['role']}`), cls: `r-${g.key}` }))} />
      </div>
    </section>
  )
}

interface Row { key: string; label: string; eur: number; cls: string }

/** Yatay çubuk liste: her satırda ad, tutar ve yüzde. Grafik kütüphanesi gerekmez. */
function Distribution({ title, rows, total, money }: { title: string; rows: Row[]; total: number; money: (eur: number) => string }) {
  const pf = new Intl.NumberFormat(useLocale(), { style: 'percent' })
  return (
    <div>
      <h3>{title}</h3>
      <table className="bars">
        <tbody>
          {rows.map((r) => {
            const pct = total > 0 ? (r.eur / total) * 100 : 0
            return (
              <tr key={r.key}>
                <td>{r.label}<span className="bar"><span className={`fill ${r.cls}`} style={{ width: `${pct}%` }} /></span></td>
                <td className="num">{money(r.eur)}<small>{pf.format(pct / 100)}</small></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Kullanıcının kendi toplam tahminiyle karşılaştırma: %5'ten fazla sapma, eksik kalem olabileceğini söyler. */
function TotalCheck({ settings: s, totalEur, db, onChange }: { settings: Settings; totalEur: number; db: DB; onChange: () => Promise<void> }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const nf = useNumberFormat()
  const calc = totalEur * s.rates.TRY
  const dev = s.reportedTotalTry ? (calc - s.reportedTotalTry) / s.reportedTotalTry : null
  const save = async (v: number | undefined) => {
    const { reportedTotalTry: _old, ...rest } = s
    await putSettings(db, { ...rest, ...(v ? { reportedTotalTry: v } : {}) }); await onChange()
  }
  return (
    <details className="check-total">
      <summary>{t('check.title')}</summary>
      <form className="inline" onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        const v = parseAmount(new FormData(form).get('reported'), locale)
        if (!(v > 0)) return flagInvalid(form, 'reported', t('edit.invalidPositive'))
        await save(v)
      }}>
        <label>{t('check.label')}<input name="reported" inputMode="decimal" defaultValue={s.reportedTotalTry ? toInput(s.reportedTotalTry, locale) : ''} /></label>
        <button className="btn">{t('edit.save')}</button>
        {s.reportedTotalTry && <button type="button" className="btn" onClick={() => void save(undefined)}>{t('check.clear')}</button>}
      </form>
      {dev !== null && (
        <p className={Math.abs(dev) <= 0.05 ? 'ok' : 'warn'} role="status">
          {Math.abs(dev) <= 0.05
            ? t('check.ok', { pct: nf(Math.abs(dev) * 100, 1) })
            : t(dev < 0 ? 'check.under' : 'check.over', { pct: nf(Math.abs(dev) * 100, 1), calc: nf(calc) })}
        </p>
      )}
    </details>
  )
}
