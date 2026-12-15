import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { DB } from '../db/db'
import { putInstitution, putItem, putSettings, type Snapshot } from '../db/repo'
import {
  CURRENCIES, GOLD_UNITS, ROLES,
  type Currency, type GoldUnit, type Item, type ItemKind, type Owner, type Role, type Settings,
} from '../db/types'
import { newId } from '../domain/defaults'
import { goldUnitPrice, isDerivedGold } from '../domain/value'
import { useNumberFormat } from './format'

interface Props { db: DB; data: Snapshot; settings: Settings; onChange: () => Promise<void> }

// Basit ekleme formları. Tam düzenleme ekranları (mevcut kaydı değiştirme, aylık akışlar)
// yol haritasında 4. haftada.

const KINDS: ItemKind[] = ['cash', 'fund', 'policy', 'pension', 'gold']
/** Formdaki sayı alanı: boşsa NaN döner, virgüllü yazımı da kabul eder. */
const num = (v: FormDataEntryValue | null) => parseFloat(String(v ?? '').replace(',', '.'))

export function Editors(p: Props) {
  return (
    <>
      <AddInstitution {...p} />
      {p.data.institutions.length > 0 && <AddItem {...p} />}
      <RatesForm {...p} />
    </>
  )
}

function AddInstitution({ db, data, onChange }: Props) {
  const { t } = useTranslation()
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const name = String(f.get('name')).trim()
    if (!name) return
    await putInstitution(db, {
      id: newId('inst'), name, country: String(f.get('country')).trim().toUpperCase().slice(0, 2),
      included: true, order: data.institutions.length,
    })
    form.reset()
    await onChange()
  }
  return (
    <section className="pan half">
      <h2>{t('edit.institution.title')}</h2>
      <form className="form" onSubmit={submit}>
        <label>{t('edit.institution.name')}<input name="name" required placeholder={t('edit.institution.namePh')} /></label>
        <label>{t('edit.institution.country')}<input name="country" maxLength={2} placeholder="TR" /></label>
        <div className="end"><button className="btn p">{t('edit.add')}</button></div>
      </form>
    </section>
  )
}

function AddItem({ db, data, onChange }: Props) {
  const { t } = useTranslation()
  const [kind, setKind] = useState<ItemKind>('cash')
  const isGold = kind === 'gold'

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const institutionId = String(f.get('institution'))
    const base = {
      id: newId('item'), institutionId, name: String(f.get('name')).trim(),
      role: (isGold ? 'gold' : f.get('role')) as Role, owner: f.get('owner') as Owner,
      included: f.get('role') !== 'excluded',
      order: data.items.filter((i) => i.institutionId === institutionId).length,
    }
    const qty = num(f.get('amount'))
    if (!base.name || Number.isNaN(qty)) return
    const item: Item = isGold
      ? { ...base, kind: 'gold', goldUnit: f.get('goldUnit') as GoldUnit, quantity: qty }
      : { ...base, kind, currency: f.get('currency') as Currency, amount: qty }
    await putItem(db, item)
    form.reset()
    setKind('cash')
    await onChange()
  }

  return (
    <section className="pan half">
      <h2>{t('edit.item.title')}</h2>
      <form className="form" onSubmit={submit}>
        <label>{t('edit.item.institution')}
          <select name="institution">{data.institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
        </label>
        <label>{t('edit.item.name')}<input name="name" required placeholder={t('edit.item.namePh')} /></label>
        <label>{t('edit.item.kind')}
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as ItemKind)}>
            {KINDS.map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}
          </select>
        </label>
        {isGold ? (
          <label>{t('edit.item.goldUnit')}
            <select name="goldUnit">{GOLD_UNITS.map((u) => <option key={u} value={u}>{t(`goldUnitName.${u}`)}</option>)}</select>
          </label>
        ) : (
          <label>{t('edit.item.currency')}
            <select name="currency">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
        )}
        <label>{isGold ? t('edit.item.quantity') : t('edit.item.amount')}
          <input name="amount" inputMode="decimal" required />
        </label>
        {!isGold && (
          <label>{t('edit.item.role')}
            <select name="role">{ROLES.filter((r) => r !== 'gold').map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}</select>
          </label>
        )}
        <label>{t('edit.item.owner')}
          <select name="owner"><option value="me">{t('edit.item.me')}</option><option value="spouse">{t('data.spouse')}</option></select>
        </label>
        <div className="end"><button className="btn p">{t('edit.add')}</button></div>
      </form>
    </section>
  )
}

function RatesForm({ db, settings: s, onChange }: Props) {
  const { t } = useTranslation()
  const nf = useNumberFormat()
  const [gram, setGram] = useState(s.goldPrices.gram24)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const r = { TRY: num(f.get('TRY')), RON: num(f.get('RON')), USD: num(f.get('USD')) }
    if (!(r.TRY > 0 && r.RON > 0 && r.USD > 0)) return
    const g = Object.fromEntries(GOLD_UNITS.map((u) => [u, num(f.get(u)) || 0])) as Record<GoldUnit, number>
    for (const u of GOLD_UNITS) if (isDerivedGold(u)) g[u] = goldUnitPrice(u, { ...g, date: '' })
    const ratesChanged = r.TRY !== s.rates.TRY || r.RON !== s.rates.RON || r.USD !== s.rates.USD
    const goldChanged = GOLD_UNITS.some((u) => g[u] !== s.goldPrices[u])
    const now = new Date().toISOString()
    await putSettings(db, {
      ...s,
      rates: ratesChanged ? { ...r, date: now.slice(0, 10), source: 'manual' } : s.rates,
      goldPrices: goldChanged ? { ...g, date: now } : s.goldPrices,
    })
    await onChange()
  }
  return (
    <section className="pan half">
      <h2>{t('edit.rates.title')}</h2>
      <p className="muted small">{t('edit.rates.help')}</p>
      {/* key: kayıt değişince form yeni değerlerle yeniden kurulur */}
      <form className="form" onSubmit={submit} key={s.rates.date + s.rates.TRY + s.goldPrices.date}>
        {(['TRY', 'RON', 'USD'] as const).map((c) => (
          <label key={c}>{t('edit.rates.per', { c })}<input name={c} inputMode="decimal" defaultValue={s.rates[c]} /></label>
        ))}
        {GOLD_UNITS.map((u) => isDerivedGold(u) ? (
          <label key={u}>{t('edit.rates.gold', { unit: t(`goldUnitName.${u}`) })}
            <output className="derived">~{nf(goldUnitPrice(u, { ...s.goldPrices, gram24: gram }))} TL</output>
          </label>
        ) : (
          <label key={u}>{t('edit.rates.gold', { unit: t(`goldUnitName.${u}`) })}
            <input name={u} inputMode="decimal" defaultValue={s.goldPrices[u] || ''}
              onChange={u === 'gram24' ? (e) => setGram(num(e.target.value) || 0) : undefined} />
          </label>
        ))}
        <div className="end"><button className="btn p">{t('edit.save')}</button></div>
      </form>
    </section>
  )
}
