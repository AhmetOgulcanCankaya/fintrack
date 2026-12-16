import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { DB } from '../db/db'
import { deleteFlow, putFlow, putSettings, type Snapshot } from '../db/repo'
import type { Currency, FlowKind, Settings } from '../db/types'
import { newId } from '../domain/defaults'
import { allCurrencies, emergencyHeldEur, essentialEur, monthEndEur, toEur } from '../domain/value'
import { flagInvalid, parseAmount, useLocale, useMoney, useNumberFormat } from './format'

interface Props { db: DB; data: Snapshot; settings: Settings; onChange: () => Promise<void> }

const FLOW_KINDS: FlowKind[] = ['income', 'fixed', 'premium', 'investment', 'spending']

/** Aylık nakit akışı: her ay tekrar eden gelir ve giderler, ay sonu kalan. */
export function FlowsPanel({ db, data, settings: s, onChange }: Props) {
  const { t } = useTranslation()
  const nf = useNumberFormat()
  const money = useMoney(s)
  const locale = useLocale()
  const remaining = monthEndEur(data.flows, s.rates)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const name = String(f.get('name')).trim()
    const amount = parseAmount(f.get('amount'), locale)
    if (!name) return
    if (!(amount > 0)) return flagInvalid(form, 'amount', t('edit.invalidPositive'))
    await putFlow(db, {
      id: newId('flow'), name, amount, currency: f.get('currency') as Currency, kind: f.get('kind') as FlowKind,
      essential: f.get('essential') === 'on', order: data.flows.length,
    })
    form.reset()
    await onChange()
  }

  return (
    <section className="pan half">
      <h2>{t('flow.title')}</h2>
      {data.flows.length === 0 && <p className="muted">{t('flow.empty')}</p>}
      <table>
        <thead className="sr-only">
          <tr><th scope="col">{t('flow.name')}</th><th scope="col">{t('edit.item.amount')}</th></tr>
        </thead>
        {FLOW_KINDS.map((k) => {
            const rows = data.flows.filter((f) => f.kind === k)
            return rows.length > 0 && (
              <tbody key={k}>
              <tr className="gh"><th scope="rowgroup" colSpan={2}>{t(`flowKind.${k}`)}</th></tr>
              {rows.map((f) => (
                <tr key={f.id}>
                  <td>
                    {f.name}
                    <small>{nf(f.amount, 2)} {f.currency}{f.essential && ` · ${t('flow.essential')}`}</small>
                  </td>
                  <td className="num">
                    {k === 'income' ? '' : '−'}{money(toEur(f.amount, f.currency, s.rates))}
                    <button className="x" aria-label={t('data.deleteNamed', { name: f.name })} title={t('data.delete')} onClick={async () => {
                      if (!confirm(t('data.deleteItemConfirm', { name: f.name }))) return
                      await deleteFlow(db, f.id); await onChange()
                    }}>×</button>
                  </td>
                </tr>
              ))}
              </tbody>
            )
          })}
      </table>
      {data.flows.length > 0 && (
        <p className={'sum ' + (remaining < 0 ? 'warn' : '')}>
          <span>{t('flow.remaining')}</span><strong>{money(remaining)}</strong>
        </p>
      )}
      <form className="form" onSubmit={submit}>
        <label>{t('flow.name')}<input name="name" required placeholder={t('flow.namePh')} /></label>
        <label>{t('flow.kind')}
          <select name="kind" defaultValue="fixed">{FLOW_KINDS.map((k) => <option key={k} value={k}>{t(`flowKind.${k}`)}</option>)}</select>
        </label>
        <label>{t('edit.item.amount')}<input name="amount" inputMode="decimal" required /></label>
        <label>{t('edit.item.currency')}
          <select name="currency">{allCurrencies(s.rates).map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <label className="check"><input type="checkbox" name="essential" />{t('flow.essentialHelp')}</label>
        <div className="end"><button className="btn p">{t('edit.add')}</button></div>
      </form>
    </section>
  )
}

/** Acil durum fonu: hedef = N ay × zorunlu gider; "güvenlik fonu" rollü kalemlerle karşılaştırılır. */
export function EmergencyPanel({ db, data, settings: s, onChange }: Props) {
  const { t } = useTranslation()
  const money = useMoney(s)
  const monthly = essentialEur(data.flows, s.rates)
  const target = monthly * s.emergencyMonths
  const held = emergencyHeldEur(data.institutions, data.items, s.rates, s.goldPrices)
  const diff = held - target
  const pct = target > 0 ? Math.min(held / target, 1) * 100 : 0
  const [bad, setBad] = useState(false)
  const errId = useId()

  return (
    <section className="pan half">
      <h2>{t('emergency.title')}</h2>
      <label className="inline">
        {t('emergency.months')}
        <input type="number" min={1} max={36} required defaultValue={s.emergencyMonths} key={s.emergencyMonths}
          aria-invalid={bad} aria-describedby={errId}
          onBlur={async (e) => {
            // Çıkışta odağı geri çekmemek için tarayıcı balonu yerine yazılı hata.
            setBad(!e.target.checkValidity())
            if (!e.target.checkValidity()) return
            const n = parseInt(e.target.value, 10)
            if (n !== s.emergencyMonths) { await putSettings(db, { ...s, emergencyMonths: n }); await onChange() }
          }} />
      </label>
      <p id={errId} className="err small" role="alert">{bad && t('emergency.monthsInvalid')}</p>
      {monthly === 0 ? <p className="muted">{t('emergency.noEssential')}</p> : (
        <>
          <p className="big">{money(held)}<span className="small muted">{t('emergency.of', { target: money(target) })}</span></p>
          <span className="bar"><span className={'fill ' + (diff >= 0 ? 'full' : '')} style={{ width: `${pct}%` }} /></span>
          <p className={diff >= 0 ? 'ok' : 'warn'}>
            {diff >= 0 ? t('emergency.surplus', { v: money(diff) }) : t('emergency.deficit', { v: money(-diff) })}
          </p>
          <p className="muted small">{t('emergency.basis', { monthly: money(monthly), n: s.emergencyMonths })}</p>
        </>
      )}
      {s.pendingTransferEur > 0 && <p className="muted small">{t('emergency.pending', { v: money(s.pendingTransferEur) })}</p>}
      {held === 0 && <p className="muted small">{t('emergency.noItems')}</p>}
    </section>
  )
}
