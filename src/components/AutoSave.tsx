import { useTranslation } from 'react-i18next'
import type { useAutoSave } from '../useAutoSave'
import { AUTOSAVE_MS } from '../useAutoSave'
import { useLocale } from './format'

/** Otomatik kayıt kartı (yedek bölümünün içinde). Desteklenmeyen tarayıcıda yalnızca açıklama gösterir. */
export function AutoSave({ auto }: { auto: ReturnType<typeof useAutoSave> }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const time = auto.lastAt ? new Date(auto.lastAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : null
  return (
    <div className="autosave">
      <h3>{t('autosave.title')}</h3>
      {!auto.supported ? <p className="muted small">{t('autosave.unsupported')}</p> : (
        <>
          <p className="muted small">{t('autosave.help', { min: AUTOSAVE_MS / 60000 })}</p>
          <div className="row">
            {auto.status === 'off' && <button className="btn" onClick={() => void auto.choose()}>{t('autosave.choose')}</button>}
            {auto.status === 'needsPermission' && <button className="btn p" onClick={() => void auto.grant()}>{t('autosave.grant')}</button>}
            {auto.status === 'ready' && <button className={auto.dirty ? 'btn p' : 'btn'} disabled={auto.saving} onClick={() => void auto.saveNow()}>{t('autosave.saveNow')}</button>}
            {auto.status !== 'off' && <button className="btn" onClick={() => void auto.disable()}>{t('autosave.disable')}</button>}
            {auto.status === 'ready' && auto.dirty && <span className="warn small">{t('autosave.dirty', { min: AUTOSAVE_MS / 60000 })}</span>}
          </div>
          <p role="status" className={auto.status === 'error' || auto.status === 'needsPermission' ? 'warn small' : 'ok small'}>
            {auto.status === 'ready' && t('autosave.on', { time: time ?? '–' })}
            {auto.status === 'needsPermission' && t('autosave.needsPermission')}
            {auto.status === 'error' && t('autosave.error')}
          </p>
        </>
      )}
    </div>
  )
}
