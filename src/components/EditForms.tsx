import { useEffect, useRef, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { DB } from '../db/db'
import { putFlow, putInstitution, putItem, type Snapshot } from '../db/repo'
import { GOLD_UNITS, ROLES, type Currency, type FlowKind, type GoldUnit, type Institution, type Item, type MonthlyFlow, type Owner, type Role, type Settings } from '../db/types'
import { allCurrencies } from '../domain/value'
import { flagInvalid, parseAmount, toInput, useLocale } from './format'

interface Base { db: DB; data: Snapshot; settings: Settings; onDone: () => Promise<void>; onCancel: () => void }

export const FLOW_KINDS: FlowKind[] = ['income', 'fixed', 'premium', 'investment', 'spending']

/** Mevcut bir kaydı değiştiren formlar. Kayıt kimliği ve sırası korunur; kalemin kurumu değiştirilebilir. */
function Shell({ title, onSubmit, onCancel, children }: { title: string; onSubmit: (e: FormEvent<HTMLFormElement>) => void; onCancel: () => void; children: React.ReactNode }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLFormElement>(null)
  // Form uzun listenin üstünde açılır; kullanıcı aşağıdaki satıra bastıysa görüş alanına getir ve odağı ilk alana ver.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    ref.current?.querySelector<HTMLElement>('input, select')?.focus({ preventScroll: true })
  }, [])
  return (
    <form ref={ref} className="form editing" onSubmit={onSubmit} aria-label={title}>
      <h3 className="full">{title}</h3>
      {children}
      <div className="end row">
        <button className="btn p">{t('edit.save')}</button>
        <button type="button" className="btn" onClick={onCancel}>{t('edit.cancel')}</button>
      </div>
    </form>
  )
}

export function EditInstitution({ db, inst, onDone, onCancel }: Base & { inst: Institution }) {
  const { t } = useTranslation()
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const name = String(f.get('name')).trim()
    if (!name) return
    await putInstitution(db, { ...inst, name, country: String(f.get('country')).trim().toUpperCase().slice(0, 2) })
    await onDone()
  }
  return (
    <Shell title={t('edit.institution.editTitle', { name: inst.name })} onSubmit={submit} onCancel={onCancel}>
      <label>{t('edit.institution.name')}<input name="name" required defaultValue={inst.name} /></label>
      <label>{t('edit.institution.country')}<input name="country" maxLength={2} defaultValue={inst.country} /></label>
    </Shell>
  )
}

export function EditItem({ db, data, settings: s, item, onDone, onCancel }: Base & { item: Item }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isGold = item.kind === 'gold'
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const name = String(f.get('name')).trim()
    const qty = parseAmount(f.get('amount'), locale)
    if (!name) return
    if (Number.isNaN(qty)) return flagInvalid(form, 'amount', t('edit.invalidNumber'))
    const institutionId = String(f.get('institution'))
    const common = {
      institutionId, name, owner: f.get('owner') as Owner,
      // Kurum değişirse kalem yeni kurumun sonuna gider.
      order: institutionId === item.institutionId ? item.order : data.items.filter((i) => i.institutionId === institutionId).length,
    }
    if (item.kind === 'gold') {
      await putItem(db, { ...item, ...common, goldUnit: f.get('goldUnit') as GoldUnit, quantity: qty })
    } else {
      const role = f.get('role') as Role
      const cost = parseAmount(f.get('costBasis'), locale)
      const { costBasis: _old, ...rest } = item
      await putItem(db, { ...rest, ...common, ...(cost > 0 ? { costBasis: cost } : {}), role, included: role === 'excluded' ? false : item.role === 'excluded' ? true : item.included, currency: f.get('currency') as Currency, amount: qty })
    }
    await onDone()
  }
  return (
    <Shell title={t('edit.item.editTitle', { name: item.name })} onSubmit={submit} onCancel={onCancel}>
      <label>{t('edit.item.institution')}
        <select name="institution" defaultValue={item.institutionId}>{data.institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
      </label>
      <label>{t('edit.item.name')}<input name="name" required defaultValue={item.name} /></label>
      {item.kind === 'gold' ? (
        <label>{t('edit.item.goldUnit')}
          <select name="goldUnit" defaultValue={item.goldUnit}>{GOLD_UNITS.map((u) => <option key={u} value={u}>{t(`goldUnitName.${u}`)}</option>)}</select>
        </label>
      ) : (
        <label>{t('edit.item.currency')}
          <select name="currency" defaultValue={item.currency}>{allCurrencies(s.rates).map((c) => <option key={c}>{c}</option>)}</select>
        </label>
      )}
      <label>{isGold ? t('edit.item.quantity') : t('edit.item.amount')}
        <input name="amount" inputMode="decimal" required defaultValue={toInput(item.kind === 'gold' ? item.quantity : item.amount, locale)} />
      </label>
      {item.kind === 'fund' && <label>{t('edit.item.costBasis')}<input name="costBasis" inputMode="decimal" defaultValue={item.costBasis ? toInput(item.costBasis, locale) : ''} /></label>}
      {item.kind !== 'gold' && (
        <label>{t('edit.item.role')}
          <select name="role" defaultValue={item.role}>{ROLES.filter((r) => r !== 'gold').map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}</select>
        </label>
      )}
      <label>{t('edit.item.owner')}
        <select name="owner" defaultValue={item.owner}><option value="me">{t('edit.item.me')}</option><option value="spouse">{t('data.spouse')}</option></select>
      </label>
    </Shell>
  )
}

/** Akış formundaki ortak alanlar (ekleme ve düzenleme aynı alanları kullanır). */
export function FlowFields({ data, settings: s, flow }: { data: Snapshot; settings: Settings; flow?: MonthlyFlow }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <>
      <label>{t('flow.name')}<input name="name" required placeholder={t('flow.namePh')} defaultValue={flow?.name} /></label>
      <label>{t('flow.kind')}
        <select name="kind" defaultValue={flow?.kind ?? 'fixed'}>{FLOW_KINDS.map((k) => <option key={k} value={k}>{t(`flowKind.${k}`)}</option>)}</select>
      </label>
      <label>{t('edit.item.amount')}<input name="amount" inputMode="decimal" required defaultValue={flow ? toInput(flow.amount, locale) : ''} /></label>
      <label>{t('edit.item.currency')}
        <select name="currency" defaultValue={flow?.currency}>{allCurrencies(s.rates).map((c) => <option key={c}>{c}</option>)}</select>
      </label>
      <label>{t('flow.item')}
        <select name="itemId" defaultValue={flow?.itemId ?? ''}>
          <option value="">{t('flow.noItem')}</option>
          {data.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </label>
      <label className="check"><input type="checkbox" name="essential" defaultChecked={flow?.essential} />{t('flow.essentialHelp')}</label>
    </>
  )
}

/** Akış formunu okur; geçersizse alanı işaretleyip null döner. */
export function readFlow(form: HTMLFormElement, locale: string, msg: string): Omit<MonthlyFlow, 'id' | 'order'> | null {
  const f = new FormData(form)
  const name = String(f.get('name')).trim()
  const amount = parseAmount(f.get('amount'), locale)
  if (!name) return null
  if (!(amount > 0)) { flagInvalid(form, 'amount', msg); return null }
  const itemId = String(f.get('itemId'))
  return {
    name, amount, currency: f.get('currency') as Currency, kind: f.get('kind') as FlowKind,
    essential: f.get('essential') === 'on', ...(itemId && { itemId }),
  }
}

export function EditFlow({ db, data, settings, flow, onDone, onCancel }: Base & { flow: MonthlyFlow }) {
  const { t } = useTranslation()
  const locale = useLocale()
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const v = readFlow(e.currentTarget, locale, t('edit.invalidPositive'))
    if (!v) return
    // itemId çıkarıldıysa eski bağlantı da silinmeli: yayılımdan önce temizle.
    const { itemId: _old, ...rest } = flow
    await putFlow(db, { ...rest, ...v })
    await onDone()
  }
  return (
    <Shell title={t('flow.editTitle', { name: flow.name })} onSubmit={submit} onCancel={onCancel}>
      <FlowFields data={data} settings={settings} flow={flow} />
    </Shell>
  )
}
