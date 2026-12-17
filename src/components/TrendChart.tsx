import { useTranslation } from 'react-i18next'
import type { Snapshot } from '../db/repo'
import type { Settings } from '../db/types'
import { closeTotalEur, growthSplit } from '../domain/close'
import { fromEur } from '../domain/value'
import { useMoney, useNumberFormat } from './format'
import { useMonthLabel } from './ClosePanel'

/** Aylık kapanışlardan toplam varlık çizgisi. Kütüphanesiz SVG; değerler her zaman yanındaki listede de yazılı. */
export function TrendChart({ data, settings: s }: { data: Snapshot; settings: Settings }) {
  const { t } = useTranslation()
  const money = useMoney(s)
  const nf = useNumberFormat()
  const label = useMonthLabel()
  const pts = [...data.closes].sort((a, b) => a.month.localeCompare(b.month)).slice(-12)
    .map((c) => ({ m: c.month, eur: closeTotalEur(c, data) }))
  if (pts.length < 2) return null
  const W = 520, H = 160, P = { l: 8, r: 8, t: 14, b: 22 }
  const vals = pts.map((p) => fromEur(p.eur, s.displayCurrency, s.rates))
  // Az veri noktasında küçük değişim abartılmasın: üst sınır, alt sınırın en az 2.000 € üstü.
  const lo = Math.min(...vals), hi = Math.max(Math.max(...vals), lo + fromEur(2000, s.displayCurrency, s.rates)), span = hi - lo
  const x = (i: number) => P.l + (i / (pts.length - 1)) * (W - P.l - P.r)
  const y = (v: number) => P.t + (1 - (v - lo) / span) * (H - P.t - P.b)
  const path = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const first = pts[0], last = pts[pts.length - 1]
  const sorted = [...data.closes].sort((a, b) => a.month.localeCompare(b.month)).slice(-12)
  const split = growthSplit(sorted[0], sorted[sorted.length - 1], data)
  const sign = (v: number) => `${v >= 0 ? '+' : '−'}${money(Math.abs(v))}`
  const change = last.eur - first.eur
  return (
    <figure className="trend">
      <figcaption><h3>{t('trend.title')}</h3>
        <p className="small muted">{t('trend.summary', { from: label(first.m), to: label(last.m), change: sign(change) })}
        {' '}{t('trend.split', { real: sign(split.realEur), fx: sign(split.fxEur) })}</p>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('trend.aria', { n: pts.length })}>
        <path d={path} fill="none" stroke="var(--acc)" strokeWidth="2.5" strokeLinejoin="round" />
        {vals.map((v, i) => <circle key={pts[i].m} cx={x(i)} cy={y(v)} r="4" fill="var(--pan)" stroke="var(--acc)" strokeWidth="2" />)}
        <text x={P.l} y={H - 6} className="ax">{label(first.m)}</text>
        <text x={W - P.r} y={H - 6} className="ax" textAnchor="end">{label(last.m)}</text>
        <text x={P.l} y={10} className="ax">{nf(hi)} {s.displayCurrency}</text>
        <text x={W - P.r} y={H - 24} className="ax" textAnchor="end">{nf(lo)}</text>
      </svg>
    </figure>
  )
}
