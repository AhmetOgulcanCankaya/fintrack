import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Snapshot } from '../db/repo'
import type { FlowKind, Item, Settings } from '../db/types'
import { emergencyHeldEur, essentialEur, groupEur, includedItems, isDerivedGold, itemValueEur, monthEndEur, toEur } from '../domain/value'
import { useLocale, useMoney, useNumberFormat } from './format'

interface Props { data: Snapshot; settings: Settings; /** Ekranda görünen önizleme; yoksa yalnızca yazdırırken görünür. */ preview?: boolean }

const FLOW_KINDS: FlowKind[] = ['income', 'fixed', 'premium', 'investment', 'spending']
/** Tek sayfaya sığan en çok tablo satırı (kurum + kalem). Aşarsa yazı küçültülmez, kalemler kurum toplamına indirilir. */
const MAX_TABLE_ROWS = 22

/**
 * Tek sayfalık (A4) rapor. Ekranda gizli; "PDF rapor" düğmesi tarayıcının yazdır penceresini açar,
 * oradan "PDF olarak kaydet" seçilir. Yalnızca "dahil" kalemler sayılır, ekrandaki panoyla aynı toplam.
 */
export function Report({ data, settings: s, preview }: Props) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [today] = useState(() => new Date())
  const nf = useNumberFormat()
  const money = useMoney(s)
  const pf = new Intl.NumberFormat(locale, { style: 'percent' })
  const items = includedItems(data.institutions, data.items)
  const byCurrency = groupEur(items, (i) => (i.kind === 'gold' ? 'gold' : i.currency), s.rates, s.goldPrices)
  const byRole = groupEur(items, (i: Item) => i.role, s.rates, s.goldPrices)
  const total = byCurrency.reduce((sum, g) => sum + g.eur, 0)
  const insts = data.institutions.filter((i) => i.included && items.some((it) => it.institutionId === i.id))
  const compact = insts.length + items.length > MAX_TABLE_ROWS

  const monthly = essentialEur(data.flows, s.rates)
  const target = monthly * s.emergencyMonths
  const held = emergencyHeldEur(data.institutions, data.items, s.rates, s.goldPrices)
  const remaining = monthEndEur(data.flows, s.rates)

  const bars = (rows: { key: string; label: string; eur: number }[]) => (
    <table className="rp-bars"><tbody>
      {rows.map((r) => (
        <tr key={r.key}>
          <td>{r.label}<span className="rp-bar"><span style={{ width: `${total > 0 ? (r.eur / total) * 100 : 0}%` }} /></span></td>
          <td className="num">{money(r.eur)}<small>{pf.format(total > 0 ? r.eur / total : 0)}</small></td>
        </tr>
      ))}
    </tbody></table>
  )

  return (
    <div className={'report' + (preview ? ' preview' : '')} aria-hidden={!preview}>
      <header>
        <h1>{t('report.title')}</h1>
        <p>{today.toLocaleDateString(locale, { dateStyle: 'long' })}</p>
      </header>
      <p className="rp-total">{money(total)}<span>{t('data.total')}</span></p>
      <p className="rp-note">
        {t('data.rates', { TRY: nf(s.rates.TRY, 2), RON: nf(s.rates.RON, 4), USD: nf(s.rates.USD, 4), date: s.rates.date })}
      </p>

      <div className="rp-grid">
        <section><h3>{t('dash.byCurrency')}</h3>
          {bars(byCurrency.map((g) => ({ ...g, label: g.key === 'gold' ? t('kind.gold') : g.key })))}
        </section>
        <section><h3>{t('dash.byRole')}</h3>
          {bars(byRole.map((g) => ({ ...g, label: t(`role.${g.key as Item['role']}`) })))}
        </section>
      </div>

      <section>
        <h3>{t('report.accounts')}</h3>
        {compact && <p className="rp-note">{t('report.compact')}</p>}
        <div className="rp-cols">
          {insts.map((inst) => {
            const rows = items.filter((i) => i.institutionId === inst.id)
            return (
              <table key={inst.id} className="rp-inst"><tbody>
                <tr className="gh">
                  <th>{inst.name}{compact && <small> · {t('data.items', { count: rows.length })}</small>}</th>
                  <td className="num">{money(rows.reduce((sum, i) => sum + itemValueEur(i, s.rates, s.goldPrices), 0))}</td>
                </tr>
                {!compact && rows.map((it) => (
                  <tr key={it.id}>
                    <td>{it.name}<small>{t(`role.${it.role}`)} · {it.kind === 'gold' ? t(`goldUnit.${it.goldUnit}`, { count: it.quantity }) : `${nf(it.amount, 2)} ${it.currency}`}</small></td>
                    <td className="num">{it.kind === 'gold' && isDerivedGold(it.goldUnit) ? '~' : ''}{money(itemValueEur(it, s.rates, s.goldPrices))}</td>
                  </tr>
                ))}
              </tbody></table>
            )
          })}
        </div>
      </section>

      <div className="rp-grid">
        <section><h3>{t('flow.title')}</h3>
          <table className="rp-bars"><tbody>
            {FLOW_KINDS.map((k) => {
              const sum = data.flows.filter((f) => f.kind === k).reduce((a, f) => a + toEur(f.amount, f.currency, s.rates), 0)
              return sum > 0 && <tr key={k}><td>{t(`flowKind.${k}`)}</td><td className="num">{k === 'income' ? '' : '−'}{money(sum)}</td></tr>
            })}
            <tr className="rp-sum"><td>{t('flow.remaining')}</td><td className="num">{money(remaining)}</td></tr>
          </tbody></table>
        </section>
        <section><h3>{t('emergency.title')}</h3>
          {monthly === 0 ? <p>{t('emergency.noEssential')}</p> : (
            <>
              <p className="rp-total sm">{money(held)}<span>{t('emergency.of', { target: money(target) })}</span></p>
              <span className="rp-bar"><span style={{ width: `${Math.min(held / target, 1) * 100}%` }} /></span>
              <p>{held >= target ? t('emergency.surplus', { v: money(held - target) }) : t('emergency.deficit', { v: money(target - held) })}</p>
              <p className="rp-note">{t('emergency.basis', { monthly: money(monthly), n: s.emergencyMonths })}</p>
            </>
          )}
          {s.pendingTransferEur > 0 && <p className="rp-note">{t('emergency.pending', { v: money(s.pendingTransferEur) })}</p>}
        </section>
      </div>
      <footer>{t('report.footer')}</footer>
    </div>
  )
}
