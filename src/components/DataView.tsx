import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import type { DB } from '../db/db'
import { deleteInstitution, deleteItem, putInstitution, putItem, type Snapshot } from '../db/repo'
import type { Institution, Item, Settings } from '../db/types'
import { isDerivedGold, itemValueEur } from '../domain/value'
import { useMoney, useNumberFormat } from './format'

interface Props { db: DB; data: Snapshot; settings: Settings; onChange: () => Promise<void> }

/** Kayıtlı kurum ve kalemlerin listesi: Dahil/Hariç ve silme burada. */
export function DataView({ db, data, settings: s, onChange }: Props) {
  const { t } = useTranslation()
  const nf = useNumberFormat()
  const money = useMoney(s)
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
      {data.institutions.length === 0 && <p className="muted">{t('data.emptyStarted')}</p>}
      <table>
        <tbody>
          {data.institutions.map((inst) => (
            <Fragment key={inst.id}>{institutionRows({
              inst, items: data.items.filter((i) => i.institutionId === inst.id), value,
              onToggle: async () => { await putInstitution(db, { ...inst, included: !inst.included }); await onChange() },
              onToggleItem: async (it) => { await putItem(db, { ...it, included: !it.included }); await onChange() },
              onDelete: async () => {
                if (!confirm(t('data.deleteInstitutionConfirm', { name: inst.name }))) return
                await deleteInstitution(db, inst.id); await onChange()
              },
              onDeleteItem: async (it) => {
                if (!confirm(t('data.deleteItemConfirm', { name: it.name }))) return
                await deleteItem(db, it.id); await onChange()
              },
            })}</Fragment>
          ))}
        </tbody>
      </table>
    </section>
  )

  // Bileşen değil, düz fonksiyon olarak çağrılır: içeride tanımlı bir bileşen her çizimde yeni tür sayılır,
  // React satırları baştan kurar ve klavye odağı kaybolur.
  function institutionRows(p: {
    inst: Institution; items: Item[]; value: (i: Item) => number
    onToggle: () => void; onToggleItem: (i: Item) => void; onDelete: () => void; onDeleteItem: (i: Item) => void
  }) {
    return (
      <>
        <tr className={'gh' + (p.inst.included ? '' : ' off')}>
          <td colSpan={2}>
            {p.inst.name} <span className="muted small">{p.inst.country}</span>
            {includeToggle(p.inst.included, p.onToggle)}
            <button className="x" aria-label={t('data.delete')} title={t('data.delete')} onClick={p.onDelete}>×</button>
          </td>
          <td className="num">{money(p.items.reduce((sum, i) => sum + p.value(i), 0))}</td>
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
              {includeToggle(it.included, () => p.onToggleItem(it))}
              <button className="x" aria-label={t('data.delete')} title={t('data.delete')} onClick={() => p.onDeleteItem(it)}>×</button>
            </td>
            <td className="num">{it.kind === 'gold' && isDerivedGold(it.goldUnit) ? '~' : ''}{money(p.value(it))}</td>
          </tr>
        ))}
      </>
    )
  }

  function includeToggle(on: boolean, onClick: () => void) {
    return <button className="tag tgl" aria-pressed={on} onClick={onClick}>{on ? t('data.included') : t('data.excluded')}</button>
  }
}
