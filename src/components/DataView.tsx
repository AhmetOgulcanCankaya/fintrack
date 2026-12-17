import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DB } from '../db/db'
import { deleteInstitution, deleteItem, putInstitution, putItem, type Snapshot } from '../db/repo'
import type { Institution, Item, Settings } from '../db/types'
import { itemValueEur } from '../domain/value'
import { useNotify } from './Shell'
import { EditInstitution, EditItem } from './EditForms'
import { useLocale, useMoney, useNumberFormat } from './format'

interface Props { db: DB; data: Snapshot; settings: Settings; onChange: () => Promise<void> }

/** Kayıtlı kurum ve kalemlerin listesi: Dahil/Hariç ve silme burada. */
export function DataView({ db, data, settings: s, onChange }: Props) {
  const { t } = useTranslation()
  const notify = useNotify()
  const nf = useNumberFormat()
  const locale = useLocale()
  const money = useMoney(s)
  const [edit, setEdit] = useState<{ type: 'inst' | 'item'; id: string } | null>(null)
  const editInst = edit?.type === 'inst' ? data.institutions.find((i) => i.id === edit.id) : undefined
  const editItem = edit?.type === 'item' ? data.items.find((i) => i.id === edit.id) : undefined
  const done = async () => { setEdit(null); await onChange() }
  const pf = new Intl.NumberFormat(useLocale(), { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' })
  const gain = (diff: number, cost: number, cur: string) =>
    `${t(diff < 0 ? 'data.loss' : 'data.profit')}: ${new Intl.NumberFormat(locale, { signDisplay: 'exceptZero', maximumFractionDigits: 0 }).format(diff)} ${cur} (${pf.format(diff / cost)})`
  const value = (it: Item) => itemValueEur(it, s.rates, s.metalPrices)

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
      {editInst && <EditInstitution {...{ db, data, settings: s }} inst={editInst} onDone={done} onCancel={() => setEdit(null)} key={editInst.id} />}
      {editItem && <EditItem {...{ db, data, settings: s }} item={editItem} onDone={done} onCancel={() => setEdit(null)} key={editItem.id} />}
      {data.institutions.length === 0 && <p className="muted">{t('data.emptyStarted')}</p>}
      <table>
        <thead className="sr-only">
          <tr><th scope="col">{t('data.colName')}</th><th scope="col">{t('data.colRole')}</th><th scope="col">{t('data.colValue')}</th></tr>
        </thead>
        {/* Her kurum kendi tbody'si: başlık satırı altındaki kalemleri gruplar. */}
        {data.institutions.map((inst) => (
            <tbody key={inst.id}>{institutionRows({
              inst, items: data.items.filter((i) => i.institutionId === inst.id), value,
              onToggle: async () => { await putInstitution(db, { ...inst, included: !inst.included }); await onChange() },
              onToggleItem: async (it) => { await putItem(db, { ...it, included: !it.included }); await onChange() },
              onEdit: () => setEdit({ type: 'inst', id: inst.id }),
              onEditItem: (it) => setEdit({ type: 'item', id: it.id }),
              onDelete: async () => {
                const items = data.items.filter((i) => i.institutionId === inst.id)
                await deleteInstitution(db, inst.id); await onChange()
                notify(t('nav.deleted', { name: inst.name }), async () => {
                  await putInstitution(db, inst)
                  await Promise.all(items.map((i) => putItem(db, i)))
                  await onChange()
                })
              },
              onDeleteItem: async (it) => {
                await deleteItem(db, it.id); await onChange()
                notify(t('nav.deleted', { name: it.name }), async () => { await putItem(db, it); await onChange() })
              },
            })}</tbody>
        ))}
      </table>
    </section>
  )

  // Bileşen değil, düz fonksiyon olarak çağrılır: içeride tanımlı bir bileşen her çizimde yeni tür sayılır,
  // React satırları baştan kurar ve klavye odağı kaybolur.
  function institutionRows(p: {
    inst: Institution; items: Item[]; value: (i: Item) => number
    onEdit: () => void; onEditItem: (i: Item) => void; onToggle: () => void; onToggleItem: (i: Item) => void; onDelete: () => void; onDeleteItem: (i: Item) => void
  }) {
    return (
      <>
        <tr className={'gh' + (p.inst.included ? '' : ' off')}>
          <th scope="rowgroup">{p.inst.name} <span className="muted small">{p.inst.country}</span></th>
          <td>
            {includeToggle(p.inst.included, p.inst.name, p.onToggle)}
            <button className="x ed" aria-label={t('edit.named', { name: p.inst.name })} title={t('edit.edit')} onClick={p.onEdit}>✎</button>
            <button className="x" aria-label={t('data.deleteNamed', { name: p.inst.name })} title={t('data.delete')} onClick={p.onDelete}>×</button>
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
                {it.kind === 'metal' ? `${t(`metal.${it.metal}`)}, ${t('metalQty', { qty: nf(it.quantity, 2) })}` : `${nf(it.amount, 2)} ${it.currency}`}
                {it.kind === 'fund' && it.costBasis ? ` · ${gain(it.amount - it.costBasis, it.costBasis, it.currency)}` : ''}
              </small>
            </td>
            <td>
              <span className={`tag r-${it.role}`}>{t(`role.${it.role}`)}</span>
              {includeToggle(it.included, it.name, () => p.onToggleItem(it))}
              <button className="x ed" aria-label={t('edit.named', { name: it.name })} title={t('edit.edit')} onClick={() => p.onEditItem(it)}>✎</button>
              <button className="x" aria-label={t('data.deleteNamed', { name: it.name })} title={t('data.delete')} onClick={() => p.onDeleteItem(it)}>×</button>
            </td>
            <td className="num">{money(p.value(it))}</td>
          </tr>
        ))}
      </>
    )
  }

  // Yazı durumu söyler; aria-pressed eklenmez, yoksa "Hariç, basılı değil" gibi çift olumsuz okunur.
  function includeToggle(on: boolean, name: string, onClick: () => void) {
    const label = on ? t('data.included') : t('data.excluded')
    return <button className="tag tgl" data-on={on} aria-label={`${label}: ${name}`} onClick={onClick}>{label}</button>
  }
}
