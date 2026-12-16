import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Snapshot } from '../db/repo'
import { ImportError, importAny } from '../import'

/** Prototip çıktısını veya FinTrack yedek dosyasını içe aktarır. */
export function ImportPanel({ onImport, hasData }: { onImport: (s: Snapshot) => Promise<void>; hasData: boolean }) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; lines: string[] } | null>(null)

  async function run(json: string) {
    try {
      const { snapshot, warnings } = importAny(json)
      if (hasData && !confirm(t('import.replaceWarning'))) return
      await onImport(snapshot)
      setMsg({
        ok: true,
        lines: [
          t('import.done', { institutions: snapshot.institutions.length, items: snapshot.items.length, flows: snapshot.flows.length }),
          ...warnings.map((w) => t(`import.warnings.${w.key as 'missingField' | 'noIncome'}`, { field: w.field })),
        ],
      })
      setText('')
    } catch (e) {
      const key = e instanceof ImportError ? (e.message as 'invalidJson' | 'notPrototype' | 'missingRates') : null
      setMsg({ ok: false, lines: [key ? t(`import.errors.${key}`) : String(e)] })
    }
  }

  return (
    <section className="pan half">
      <h2>{t('import.title')}</h2>
      <p className="muted">{t('import.help')}</p>
      <label className="field">{t('import.textLabel')}
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t('import.placeholder')} rows={5} />
      </label>
      <div className="row">
        <button className="btn p" disabled={!text.trim()} onClick={() => void run(text)}>{t('import.submit')}</button>
        <label className="muted small">
          {t('import.file')}{' '}
          <input type="file" accept="application/json,.json" onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f) await run(await f.text())
            e.target.value = ''
          }} />
        </label>
      </div>
      {hasData && <p className="muted small">{t('import.replaceWarning')}</p>}
      <div role="status" className={msg?.ok ? 'ok' : 'err'}>{msg?.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
    </section>
  )
}
