import { t } from './i18n'
import { setNameMode, useNameMode, type NameMode } from './names'

export function NameSwitch() {
  const mode = useNameMode()
  const opts: NameMode[] = ['orig', 'alt']
  return (
    <div className="lang-switch name-switch" role="group" aria-label={t('names.label')} title={t('names.hint')}>
      <span className="switch-label">{t('names.label')}</span>
      {opts.map((m) => (
        <button key={m} className={m === mode ? 'on' : ''} aria-pressed={m === mode} onClick={() => setNameMode(m)}>
          {t('names.' + m)}
        </button>
      ))}
    </div>
  )
}
