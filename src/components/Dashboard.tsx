import { useTranslation } from 'react-i18next'
import type { DB } from '../db/db'
import { putSettings, type Snapshot } from '../db/repo'
import type { Item, Settings } from '../db/types'
import { allCurrencies, groupEur, includedItems } from '../domain/value'
import { useLocale, useMoney, useNumberFormat, useRateFormat } from './format'

interface Props { db: DB; data: Snapshot; settings: Settings; onChange: () => Promise<void>; ratesFailed: boolean }

/** Pano: toplam varlık, para birimi ve rol dağılımı. Yalnızca "dahil" kalemler sayılır. */
export function Dashboard({ db, data, settings: s, onChange, ratesFailed }: Props) {
  const { t } = useTranslation()
  const nf = useNumberFormat()
  const money = useMoney(s)
  const rf = useRateFormat()
  const items = includedItems(data.institutions, data.items)
  const byCurrency = groupEur(items, (i) => (i.kind === 'gold' ? 'gold' : i.currency), s.rates, s.goldPrices)
  const byRole = groupEur(items, (i: Item) => i.role, s.rates, s.goldPrices)
  const total = byCurrency.reduce((sum, g) => sum + g.eur, 0)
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
      <p className="big">{money(total)}<span className="small muted">{t('data.total')}</span></p>
      <p className="muted small">
        {t('data.rates', { TRY: nf(s.rates.TRY, 2), RON: nf(s.rates.RON, 4), USD: nf(s.rates.USD, 4), date: s.rates.date })}
        {custom.map(([c, v]) => ` · ${rf(v.rate)} ${c}${v.ecb ? '' : ` (${t('rates.source.manual')})`}`).join('')}
        {' · '}{t(`rates.source.${s.rates.source}`)}
        {ratesFailed && <span className="warn"> · {t('rates.offline')}</span>}
      </p>
      <div className="dist">
        <Distribution title={t('dash.byCurrency')} total={total} money={money}
          rows={byCurrency.map((g) => ({ ...g, label: g.key === 'gold' ? t('kind.gold') : g.key, cls: g.key === 'gold' ? 'r-gold' : '' }))} />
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
