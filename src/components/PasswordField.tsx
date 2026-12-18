import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface Props {
  label: string
  name?: string
  value?: string
  onChange?: (v: string) => void
  describedBy?: string
  autoComplete?: 'new-password' | 'current-password'
  autoFocus?: boolean
}

/** Parola alanı: uygulamanın alan stiline uyar, "Göster/Gizle" düğmesi vardır (yanlış yazmayı önler). */
export function PasswordField({ label, name, value, onChange, describedBy, autoComplete = 'new-password', autoFocus }: Props) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)
  const id = useId()
  return (
    <label className="field" htmlFor={id}>{label}
      <span className="pw">
        <input id={id} name={name} type={shown ? 'text' : 'password'} autoComplete={autoComplete} autoFocus={autoFocus}
          value={value} onChange={onChange && ((e) => onChange(e.target.value))} aria-describedby={describedBy}
          spellCheck={false} autoCapitalize="none" />
        <button type="button" className="pw-toggle" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? t('password.hide') : t('password.show')}</button>
      </span>
    </label>
  )
}
