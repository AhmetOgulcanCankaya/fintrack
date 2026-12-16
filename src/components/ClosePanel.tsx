import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Snapshot } from '../db/repo'
import type { Settings } from '../db/types'
import { closeTotalEur, monthKey } from '../domain/close'
import { useLocale, useMoney } from './format'
import { TrendChart } from './TrendChart'

interface Props {
  data: Snapshot; settings: Settings
  onClose: (month: string) => Promise<void>
  /** Kapanıştan hemen sonra yedek önerilen ay (varsa). */
  offerMonth: string | null
  onBackup: (filename: string) => Promise<void>
  onDismissOffer: () => void
}

/** "2026-12" → "Aralık 2026" (seçili dilde). */
export function useMonthLabel() {
  const locale = useLocale()
  return (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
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
        <label>{t('close.month')}<input type="month" name="month" required value={month} onChange={(e) => setMonth(e.target.value)} /></label>
        <button className="btn p">{exists ? t('close.redo') : t('close.action')}</button>
      </form>

      {offerMonth && (
        <form className="inline offer" role="status" onSubmit={async (e) => {
          e.preventDefault()
          const name = String(new FormData(e.currentTarget).get('filename')).trim()
          if (name) await onBackup(name.endsWith('.json') ? name : `${name}.json`)
        }}>
          <p className="ok full">{t('close.done', { month: label(offerMonth) })}</p>
          <label>{t('close.filename')}<input name="filename" required defaultValue={`fintrack-kapanis-${offerMonth}.json`} /></label>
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
