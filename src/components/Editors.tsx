import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { DB } from '../db/db'
import { putInstitution, putItem, putSettings, type Snapshot } from '../db/repo'
import {
  GOLD_UNITS, ROLES,
  type Currency, type GoldUnit, type Item, type ItemKind, type Owner, type Role, type Settings,
} from '../db/types'
import { newId } from '../domain/defaults'
import { fetchEcbAll } from '../domain/rates'
import { allCurrencies, goldUnitPrice, isDerivedGold, rateOf } from '../domain/value'
import { flagInvalid, parseAmount, toInput, useLocale, useNumberFormat, useRateFormat } from './format'

interface Props { db: DB; data: Snapshot; settings: Settings; onChange: () => Promise<void> }

// Basit ekleme formları; App hangilerinin ne zaman görüneceğine karar verir. Tam düzenleme ekranları (mevcut kaydı değiştirme, aylık akışlar)
// yol haritasında 4. haftada.

const KINDS: ItemKind[] = ['cash', 'fund', 'policy', 'pension', 'gold']

export function AddInstitution({ db, data, onChange }: Props) {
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

export function AddItem({ db, data, settings: s, onChange }: Props) {
  const { t } = useTranslation()
  const locale = useLocale()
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
    const qty = parseAmount(f.get('amount'), locale)
    const cost = parseAmount(f.get('costBasis'), locale)
    if (!base.name) return
    if (Number.isNaN(qty)) return flagInvalid(form, 'amount', t('edit.invalidNumber'))
    const item: Item = isGold
      ? { ...base, kind: 'gold', goldUnit: f.get('goldUnit') as GoldUnit, quantity: qty }
      : { ...base, kind, currency: f.get('currency') as Currency, amount: qty, ...(cost > 0 && kind === 'fund' ? { costBasis: cost } : {}) }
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
            <select name="currency">{allCurrencies(s.rates).map((c) => <option key={c}>{c}</option>)}</select>
          </label>
        )}
        <label>{isGold ? t('edit.item.quantity') : t('edit.item.amount')}
          <input name="amount" inputMode="decimal" required />
        </label>
        {kind === 'fund' && <label>{t('edit.item.costBasis')}<input name="costBasis" inputMode="decimal" /></label>}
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

export function RatesForm({ db, settings: s, onChange }: Props) {
  const { t } = useTranslation()
  const nf = useNumberFormat()
  const locale = useLocale()
  const [gram, setGram] = useState(s.goldPrices.gram24)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const r = { TRY: parseAmount(f.get('TRY'), locale), RON: parseAmount(f.get('RON'), locale), USD: parseAmount(f.get('USD'), locale) }
    const bad = (['TRY', 'RON', 'USD'] as const).find((c) => !(r[c] > 0))
    if (bad) return flagInvalid(form, bad, t('edit.invalidPositive'))
    const g = Object.fromEntries(GOLD_UNITS.map((u) => [u, parseAmount(f.get(u), locale) || 0])) as Record<GoldUnit, number>
    for (const u of GOLD_UNITS) if (isDerivedGold(u)) g[u] = goldUnitPrice(u, { ...g, date: '' })
    const custom = Object.fromEntries(Object.entries(s.rates.custom ?? {}).map(([c, v]) => {
      const rate = parseAmount(f.get(c), locale)
      return [c, rate > 0 ? { ...v, rate } : v]
    }))
    const ratesChanged = r.TRY !== s.rates.TRY || r.RON !== s.rates.RON || r.USD !== s.rates.USD ||
      Object.entries(custom).some(([c, v]) => v.rate !== s.rates.custom?.[c]?.rate)
    const goldChanged = GOLD_UNITS.some((u) => g[u] !== s.goldPrices[u])
    const now = new Date().toISOString()
    await putSettings(db, {
      ...s,
      rates: ratesChanged ? { ...r, ...(s.rates.custom && { custom }), date: now.slice(0, 10), source: 'manual' } : s.rates,
      goldPrices: goldChanged ? { ...g, date: now } : s.goldPrices,
    })
    await onChange()
  }
  return (
    <section className="pan half">
      <h2>{t('edit.rates.title')}</h2>
      <p className="muted small">{t('edit.rates.help')}</p>
      {/* key: kayıt veya dil değişince form yeni değerlerle yeniden kurulur (sayı biçimi dile bağlı) */}
      <form className="form" onSubmit={submit} key={locale + JSON.stringify(s.rates) + s.goldPrices.date}>
        {allCurrencies(s.rates).filter((c) => c !== 'EUR').map((c) => (
          <label key={c}>{t('edit.rates.per', { c })}<input name={c} inputMode="decimal" defaultValue={toInput(rateOf(c, s.rates), locale)} /></label>
        ))}
        {GOLD_UNITS.map((u) => isDerivedGold(u) ? (
          <label key={u}>{t('edit.rates.gold', { unit: t(`goldUnitName.${u}`) })}
            <output className="derived">~{nf(goldUnitPrice(u, { ...s.goldPrices, gram24: gram }))} TL</output>
          </label>
        ) : (
          <label key={u}>{t('edit.rates.gold', { unit: t(`goldUnitName.${u}`) })}
            <input name={u} inputMode="decimal" defaultValue={s.goldPrices[u] ? toInput(s.goldPrices[u], locale) : ''}
              onChange={u === 'gram24' ? (e) => setGram(parseAmount(e.target.value, locale) || 0) : undefined} />
          </label>
        ))}
        <div className="end"><button className="btn p">{t('edit.save')}</button></div>
      </form>
    </section>
  )
}

/**
 * Temel dört birimin dışında para birimi ekler. Kod ECB'de varsa kuru oradan gelir ve her açılışta
 * güncellenir; yoksa kullanıcının girdiği kur kullanılır (ör. kripto veya ECB'nin yayımlamadığı birimler).
 */
export function CurrencyForm({ db, data, settings: s, onChange }: Props) {
  const { t } = useTranslation()
  const rf = useRateFormat()
  const locale = useLocale()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const custom = Object.entries(s.rates.custom ?? {})
  const used = new Set<string>([s.displayCurrency, ...data.items.flatMap((i) => (i.kind === 'gold' ? [] : [i.currency])), ...data.flows.map((f) => f.currency)])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const code = String(f.get('code')).trim().toUpperCase()
    if (!/^[A-Z]{3}$/.test(code)) return setMsg({ ok: false, text: t('currency.invalid') })
    if (allCurrencies(s.rates).includes(code)) return setMsg({ ok: false, text: t('currency.exists', { code }) })
    setBusy(true)
    const ecb = await fetchEcbAll().then((j) => j.rates[code], () => null)
    setBusy(false)
    const manual = parseAmount(f.get('rate'), locale)
    const rate = ecb && ecb > 0 ? ecb : manual
    if (!(rate > 0)) return setMsg({ ok: false, text: t(ecb === null ? 'currency.offline' : 'currency.notEcb', { code }) })
    await putSettings(db, { ...s, rates: { ...s.rates, custom: { ...s.rates.custom, [code]: { rate, ecb: !!ecb } } } })
    form.reset()
    setMsg({ ok: true, text: t(ecb ? 'currency.addedEcb' : 'currency.addedManual', { code, rate: rf(rate) }) })
    await onChange()
  }

  async function remove(code: string) {
    const rest = { ...s.rates.custom }
    delete rest[code]
    await putSettings(db, { ...s, rates: { ...s.rates, custom: rest } })
    await onChange()
  }

  return (
    <section className="pan half">
      <h2>{t('currency.title')}</h2>
      <p className="muted small">{t('currency.help')}</p>
      {custom.length > 0 && (
        <p>
          {custom.map(([c, v]) => (
            <span key={c} className="tag">
              {c} · {rf(v.rate)} · {v.ecb ? 'ECB' : t('rates.source.manual')}
              {!used.has(c) && <button className="x" aria-label={t('data.deleteNamed', { name: c })} title={t('data.delete')} onClick={() => void remove(c)}>×</button>}
            </span>
          ))}
        </p>
      )}
      <form className="form" onSubmit={submit}>
        <label>{t('currency.code')}<input name="code" required maxLength={3} placeholder="CHF" autoCapitalize="characters" /></label>
        <label>{t('currency.rate')}<input name="rate" inputMode="decimal" placeholder={t('currency.ratePh')} /></label>
        <div className="end"><button className="btn p" disabled={busy}>{t('edit.add')}</button></div>
      </form>
      <p className={msg?.ok ? 'ok small' : 'err small'} role="status">{msg?.text}</p>
    </section>
  )
}
