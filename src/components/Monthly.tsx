import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { DB } from '../db/db'
import { deleteFlow, putFlow, putSettings, type Snapshot } from '../db/repo'
import type { Settings } from '../db/types'
import { newId } from '../domain/defaults'
import { emergencyHeldEur, includedItems, investableEur, fromEur, essentialEur, monthEndEur, toEur } from '../domain/value'
import { EditFlow, FLOW_KINDS, FlowFields, readFlow } from './EditForms'
import { flagInvalid, parseAmount, toInput, useLocale, useMoney, useNumberFormat } from './format'

interface Props { db: DB; data: Snapshot; settings: Settings; onChange: () => Promise<void> }

/** Aylık nakit akışı: her ay tekrar eden gelir ve giderler, ay sonu kalan. */
export function FlowsPanel({ db, data, settings: s, onChange }: Props) {
  const { t } = useTranslation()
  const nf = useNumberFormat()
  const money = useMoney(s)
  const locale = useLocale()
  const remaining = monthEndEur(data.flows, s.rates)

  const [editId, setEditId] = useState<string | null>(null)
  const editing = data.flows.find((f) => f.id === editId)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const v = readFlow(form, locale, t('edit.invalidPositive'))
    if (!v) return
    await putFlow(db, { id: newId('flow'), ...v, order: data.flows.length })
    form.reset()
    await onChange()
  }

  return (
    <section className="pan half">
      <h2>{t('flow.title')}</h2>
      {data.flows.length === 0 && <p className="muted">{t('flow.empty')}</p>}
      {editing && <EditFlow {...{ db, data, settings: s }} flow={editing} onCancel={() => setEditId(null)}
        onDone={async () => { setEditId(null); await onChange() }} key={editing.id} />}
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
                    <small>{nf(f.amount, 2)} {f.currency}{f.essential && ` · ${t('flow.essential')}`}{f.itemId && data.items.some((i) => i.id === f.itemId) && ` · → ${data.items.find((i) => i.id === f.itemId)?.name}`}</small>
                  </td>
                  <td className="num">
                    {k === 'income' ? '' : '−'}{money(toEur(f.amount, f.currency, s.rates))}
                    <button className="x ed" aria-label={t('edit.named', { name: f.name })} title={t('edit.edit')} onClick={() => setEditId(f.id)}>✎</button>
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
        <FlowFields data={data} settings={s} />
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
  const remaining = monthEndEur(data.flows, s.rates)
  const investable = investableEur(remaining, held, target)
  // Açığı önce EUR cinsinden güvenlik fonu kalemiyle kapat (kullanıcı kararı).
  const eurItem = includedItems(data.institutions, data.items).find((i) => i.role === 'emergency' && i.kind !== 'gold' && i.currency === 'EUR')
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
      {monthly > 0 && remaining > 0 && diff !== 0 && (
        <p className="muted small">{diff > 0
          ? t('emergency.monthsSurplus', { n: Math.ceil(diff / remaining) })
          : t('emergency.monthsDeficit', { n: Math.ceil(-diff / remaining) })}
          {diff < 0 && eurItem && ` ${t('emergency.fillFirst', { name: eurItem.name })}`}
        </p>
      )}
      {monthly > 0 && (
        <p className="invest">
          <span>{t('emergency.investable')}</span><strong>{money(investable)}</strong>
          <small className="muted">{t('emergency.investableBasis', { month: money(Math.max(remaining, 0)), surplus: money(Math.max(diff, 0)) })}</small>
        </p>
      )}
      <PendingTransfer {...{ db, settings: s, onChange }} />
      {held === 0 && <p className="muted small">{t('emergency.noItems')}</p>}
    </section>
  )
}

/** Fona aktarılmayı bekleyen tek tutar: elle girilir, para gelince sıfırlanır. Tutar gösterim para biriminde yazılır, EUR saklanır. */
function PendingTransfer({ db, settings: s, onChange }: Pick<Props, 'db' | 'settings' | 'onChange'>) {
  const { t } = useTranslation()
  const locale = useLocale()
  const money = useMoney(s)
  const save = async (eur: number) => { await putSettings(db, { ...s, pendingTransferEur: eur }); await onChange() }
  return (
    <form className="inline pending" key={s.pendingTransferEur + s.displayCurrency} onSubmit={async (e) => {
      e.preventDefault()
      const form = e.currentTarget
      const v = parseAmount(new FormData(form).get('pending'), locale)
      if (!(v >= 0)) return flagInvalid(form, 'pending', t('edit.invalidNumber'))
      await save(toEur(v, s.displayCurrency, s.rates))
    }}>
      <label>{t('emergency.pendingLabel', { c: s.displayCurrency })}
        <input name="pending" inputMode="decimal" defaultValue={toInput(Math.round(fromEur(s.pendingTransferEur, s.displayCurrency, s.rates) * 100) / 100, locale)} />
      </label>
      <button className="btn">{t('edit.save')}</button>
      {s.pendingTransferEur > 0 && <button type="button" className="btn" onClick={() => void save(0)}>{t('emergency.arrived')}</button>}
      {s.pendingTransferEur > 0 && <span className="muted small">{t('emergency.pending', { v: money(s.pendingTransferEur) })}</span>}
    </form>
  )
}
