import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Snapshot } from '../db/repo'
import { autosaveSupported, openFile, type FileHandle } from '../autosave'
import { decryptText, isEncrypted, type EncryptedBackup } from '../backup/crypto'
import { ImportError, importAny } from '../import'
import { PasswordField } from './PasswordField'

interface Props { onImport: (s: Snapshot) => Promise<void>; hasData: boolean; onBackupFile?: (h: FileHandle) => void }

/** Prototip çıktısını veya FinTrack yedek dosyasını içe aktarır. Chrome/Edge'de dosya yeri bilinerek açılır; yedekse `onBackupFile` ile otomatik kayıt önerilir. */
export function ImportPanel({ onImport, hasData, onBackupFile }: Props) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; lines: string[] } | null>(null)
  const canOpen = !!onBackupFile && autosaveSupported()
  // Şifreli yedek: önce parola istenir. Şifreli dosya otomatik kayda önerilmez (kayıt şifresiz yazar).
  const [locked, setLocked] = useState<EncryptedBackup | null>(null)
  const [pw, setPw] = useState('')

  async function unlock() {
    if (!locked) return
    try {
      const plain = await decryptText(locked, pw)
      setLocked(null)
      setPw('')
      await run(plain)
    } catch {
      setMsg({ ok: false, lines: [t('import.errors.wrongPassword')] })
    }
  }

  async function run(json: string, handle?: FileHandle) {
    try {
      const raw: unknown = (() => { try { return JSON.parse(json) } catch { return null } })()
      if (isEncrypted(raw)) {
        setLocked(raw)
        setMsg(null)
        return
      }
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
      // Yalnızca FinTrack yedeği aynı biçimde yazılabilir; prototip çıktısının üzerine yazmayı önermeyiz.
      if (handle && (JSON.parse(json) as { format?: unknown }).format === 'fintrack') onBackupFile?.(handle)
    } catch (e) {
      const key = e instanceof ImportError ? (e.message as 'invalidJson' | 'notPrototype' | 'missingRates' | 'invalidBackup') : null
      setMsg({ ok: false, lines: [key ? t(`import.errors.${key}`, { detail: (e as ImportError).detail }) : String(e)] })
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
        {canOpen ? (
          <button className="btn" onClick={async () => {
            const f = await openFile()
            if (f) await run(f.text, f.handle)
          }}>{t('import.openFile')}</button>
        ) : (
          <label className="muted small">
            {t('import.file')}{' '}
            <input type="file" accept="application/json,.json" onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) await run(await f.text())
              e.target.value = ''
            }} />
          </label>
        )}
      </div>
      {locked && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); void unlock() }}>
          <PasswordField label={t('import.password')} value={pw} onChange={setPw} autoComplete="current-password" autoFocus />
          <button className="btn p" disabled={!pw}>{t('import.unlock')}</button>
        </form>
      )}
      {hasData && <p className="muted small">{t('import.replaceWarning')}</p>}
      <div role="status" className={msg?.ok ? 'ok' : 'err'}>{msg?.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
    </section>
  )
}
