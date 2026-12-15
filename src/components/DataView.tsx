import { useTranslation } from 'react-i18next'
import type { DB } from '../db/db'
import { deleteInstitution, deleteItem, putInstitution, putItem, type Snapshot } from '../db/repo'
import type { Institution, Item, Settings } from '../db/types'
import { isDerivedGold, itemValueEur, totalEur } from '../domain/value'
import { useNumberFormat } from './format'

interface Props { db: DB; data: Snapshot; settings: Settings; onChange: () => Promise<void>; ratesFailed: boolean }

/** Kayıtlı kurum ve kalemlerin listesi: Dahil/Hariç ve silme burada. */
export function DataView({ db, data, settings: s, onChange, ratesFailed }: Props) {
  const { t } = useTranslation()
  const nf = useNumberFormat()
  const value = (it: Item) => itemValueEur(it, s.rates, s.goldPrices)

  return (
    <section className="pan">
      <h2>{t('data.title')}</h2>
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
        {' · '}{t(`rates.source.${s.rates.source}`)}
        {ratesFailed && <span className="warn"> · {t('rates.offline')}</span>}
      </p>
      <p className="big">
        {nf(totalEur(data.institutions, data.items, s.rates, s.goldPrices))} €
        <span className="muted small"> {t('data.total')}</span>
      </p>
      {data.institutions.length === 0 && <p className="muted">{t('data.emptyStarted')}</p>}
      <table>
        <tbody>
          {data.institutions.map((inst) => (
            <InstitutionRows key={inst.id} inst={inst} items={data.items.filter((i) => i.institutionId === inst.id)}
              value={value}
              onToggle={async () => { await putInstitution(db, { ...inst, included: !inst.included }); await onChange() }}
              onToggleItem={async (it) => { await putItem(db, { ...it, included: !it.included }); await onChange() }}
              onDelete={async () => {
                if (!confirm(t('data.deleteInstitutionConfirm', { name: inst.name }))) return
                await deleteInstitution(db, inst.id); await onChange()
              }}
              onDeleteItem={async (it) => {
                if (!confirm(t('data.deleteItemConfirm', { name: it.name }))) return
                await deleteItem(db, it.id); await onChange()
              }} />
          ))}
        </tbody>
      </table>
    </section>
  )

  function InstitutionRows(p: {
    inst: Institution; items: Item[]; value: (i: Item) => number
    onToggle: () => void; onToggleItem: (i: Item) => void; onDelete: () => void; onDeleteItem: (i: Item) => void
  }) {
    return (
      <>
        <tr className={'gh' + (p.inst.included ? '' : ' off')}>
          <td colSpan={2}>
            {p.inst.name} <span className="muted small">{p.inst.country}</span>
            <IncludeToggle on={p.inst.included} onClick={p.onToggle} />
            <button className="x" aria-label={t('data.delete')} title={t('data.delete')} onClick={p.onDelete}>×</button>
          </td>
          <td className="num">{nf(p.items.reduce((sum, i) => sum + p.value(i), 0))} €</td>
        </tr>
        {p.items.map((it) => (
          <tr key={it.id} className={p.inst.included && it.included ? '' : 'off'}>
            <td>
              {it.name}
              {it.owner === 'spouse' && <span className="muted small"> ({t('data.spouse')})</span>}
              <small>
                {t(`kind.${it.kind}`)} ·{' '}
                {it.kind === 'gold' ? t(`goldUnit.${it.goldUnit}`, { count: it.quantity }) : `${nf(it.amount, 2)} ${it.currency}`}
              </small>
            </td>
            <td>
              <span className={`tag r-${it.role}`}>{t(`role.${it.role}`)}</span>
              <IncludeToggle on={it.included} onClick={() => p.onToggleItem(it)} />
              <button className="x" aria-label={t('data.delete')} title={t('data.delete')} onClick={() => p.onDeleteItem(it)}>×</button>
            </td>
            <td className="num">{it.kind === 'gold' && isDerivedGold(it.goldUnit) ? '~' : ''}{nf(p.value(it))} €</td>
          </tr>
        ))}
      </>
    )
  }

  function IncludeToggle({ on, onClick }: { on: boolean; onClick: () => void }) {
    return <button className="tag tgl" aria-pressed={on} onClick={onClick}>{on ? t('data.included') : t('data.excluded')}</button>
  }
}
