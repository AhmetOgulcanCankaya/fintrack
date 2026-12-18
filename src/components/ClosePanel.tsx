import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Snapshot } from '../db/repo'
import type { Settings } from '../db/types'
import { closeTotalEur, monthKey } from '../domain/close'
import { useLocale, useMoney, useMonthLabel } from './format'
import { TrendChart } from './TrendChart'
import { PasswordField } from './PasswordField'

interface Props {
  data: Snapshot; settings: Settings
  onClose: (month: string) => Promise<void>
  /** Kapanıştan hemen sonra yedek önerilen ay (varsa). */
  offerMonth: string | null
  onBackup: (filename: string, password?: string) => Promise<void>
  onDismissOffer: () => void
}

/** Aylık kapanış: istenen zamanda alınır; aynı ay yeniden kapatılırsa üzerine yazılır. */
export function ClosePanel({ data, settings: s, onClose, offerMonth, onBackup, onDismissOffer }: Props) {
  const { t } = useTranslation()
  const money = useMoney(s)
  const label = useMonthLabel()
  const [month, setMonth] = useState(() => monthKey(new Date()))
  const closes = [...data.closes].sort((a, b) => b.month.localeCompare(a.month))
  const exists = closes.some((c) => c.month === month)

  return (
    <section className="pan half">
      <h2>{t('close.title')}</h2>
      <p className="muted small">{t('close.help')}</p>
      <form className="inline" onSubmit={async (e) => {
        e.preventDefault()
        if (!month) return
        if (exists && !confirm(t('close.overwriteConfirm', { month: label(month) }))) return
        await onClose(month)
      }}>
        <MonthPicker value={month} onChange={setMonth} />
        <button className="btn p">{exists ? t('close.redo') : t('close.action')}</button>
      </form>

      {offerMonth && (
        <form className="inline offer" role="status" onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const name = String(f.get('filename')).trim()
          if (name) await onBackup(name.endsWith('.json') ? name : `${name}.json`, String(f.get('password')) || undefined)
        }}>
          <p className="ok full">{t('close.done', { month: label(offerMonth) })}</p>
          <label className="field">{t('close.filename')}<input name="filename" required defaultValue={`fintrack-kapanis-${offerMonth}.json`} /></label>
          <PasswordField name="password" label={t('backup.password')} describedBy="close-pw-help" />
          <p id="close-pw-help" className="muted small full">{t('close.passwordHelp')}</p>
          <button className="btn p">{t('close.download')}</button>
          <button type="button" className="btn" onClick={onDismissOffer}>{t('close.later')}</button>
        </form>
      )}

      <TrendChart data={data} settings={s} />
      {closes.length > 0 && (
        <table>
          <thead className="sr-only"><tr><th scope="col">{t('close.month')}</th><th scope="col">{t('data.total')}</th></tr></thead>
          <tbody>
            {closes.slice(0, 6).map((c) => (
              <tr key={c.month}>
                <td>{label(c.month)}<small>{t('flow.remaining')}: {money(c.remainingEur)}</small></td>
                <td className="num">{money(closeTotalEur(c, data))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

/** Ay seçici: tarayıcının kendi (tarayıcı diliyle çıkan) ay kutusu yerine uygulamanın seçili dilinde ay adı + yıl. */
function MonthPicker({ value, onChange }: { value: string; onChange: (m: string) => void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [y, m] = value.split('-').map(Number)
  const names = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString(locale, { month: 'long' }))
  const set = (year: number, month: number) => year >= 1900 && year <= 2200 && onChange(`${year}-${String(month).padStart(2, '0')}`)
  return (
    <>
      <label>{t('close.month')}
        <select value={m} onChange={(e) => set(y, +e.target.value)}>{names.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select>
      </label>
      <label>{t('close.year')}<input type="number" min={1900} max={2200} value={y} onChange={(e) => set(+e.target.value, m)} /></label>
    </>
  )
}
